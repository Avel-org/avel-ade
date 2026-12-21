//! The desktop shell, and nothing more (docs/backend-modules.md §1): it opens the window, reads the factory token from
//! the OS keychain, starts the engine, and hands the engine's port and a per-launch token to the UI. Every rule lives in
//! the engine; keep logic out of here.
//!
//! The contract with the engine (engine/src/main.ts):
//! - the shell writes one JSON line on the engine's stdin: { "apiToken": "...", "factoryToken": "..." | null }.
//!   Tokens never go on the command line or in the environment, where other processes can read them;
//! - the engine listens on 127.0.0.1 and prints one JSON line on stdout: { "port": 1234 };
//! - the shell keeps stdin open while it runs; the engine exits when it closes. On exit the shell also closes it,
//!   then kills the engine if it's still there, so no process is left behind.

use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{Manager, RunEvent, State};

/// Where the UI finds the engine. The token lives only in memory, in the shell and the UI.
#[derive(Clone, Serialize)]
struct EngineInfo {
    port: u16,
    token: String,
}

/// The running engine: what the UI is told, and the handles that keep it alive.
struct Engine {
    info: Result<EngineInfo, String>,
    process: Mutex<Option<(Child, ChildStdin)>>,
}

/// How long the engine has to print its port before the shell gives up.
const START_TIMEOUT: Duration = Duration::from_secs(15);
/// The keychain entry the factory token is kept under (auth writes it; the shell only reads it).
const KEYCHAIN_SERVICE: &str = "avel-ade";
const KEYCHAIN_USER: &str = "factory";

/// The UI asks once at start: the engine's port and the per-launch token, or why the engine isn't there.
#[tauri::command]
fn engine_info(engine: State<'_, Engine>) -> Result<EngineInfo, String> {
    engine.info.clone()
}

/// A fresh 256-bit token for this launch, as hex.
fn launch_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| format!("No randomness for the launch token: {e}"))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// The factory token, if this device is signed in. Read from Windows Credential Manager, never from a file.
fn factory_token() -> Option<String> {
    keyring::Entry::new(KEYCHAIN_SERVICE, KEYCHAIN_USER)
        .and_then(|entry| entry.get_password())
        .ok()
}

/// What to run. In development, the stand-in, with the Node on this machine. A release build will run the engine's
/// own executable beside the app's, once the engine ships as one (backend build order).
fn engine_command() -> Result<Command, String> {
    if cfg!(debug_assertions) {
        // In development the engine runs from source with Node (22.18+ runs .ts and node:sqlite without flags). Both
        // paths are absolute, from this crate's folder: a relative --data-dir would resolve from wherever the app was
        // started. `--dev` also lets in the UI from Vite on localhost:1420.
        let repo = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        let mut cmd = Command::new("node");
        cmd.arg(repo.join("engine").join("src").join("main.ts"))
            .arg("--dev")
            .arg("--data-dir")
            .arg(repo.join("engine").join(".data"));
        Ok(cmd)
    } else {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let engine = exe.with_file_name(if cfg!(windows) { "avel-engine.exe" } else { "avel-engine" });
        if !engine.exists() {
            return Err("This build has no engine yet: it ships once the engine is built.".into());
        }
        Ok(Command::new(engine))
    }
}

/// Start the engine, give it its tokens on stdin, and wait for its port.
fn start_engine() -> Result<(EngineInfo, Child, ChildStdin), String> {
    let token = launch_token()?;
    let mut cmd = engine_command()?;
    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::inherit());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000; // no console window flashing up for the engine
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = cmd.spawn().map_err(|e| format!("The engine didn't start: {e}"))?;

    let mut stdin = child.stdin.take().ok_or("The engine has no stdin.")?;
    let hello = serde_json::json!({ "apiToken": token, "factoryToken": factory_token() });
    writeln!(stdin, "{hello}")
        .and_then(|_| stdin.flush())
        .map_err(|e| format!("The engine didn't take its tokens: {e}"))?;

    // Read its first line on another thread, so a silent engine can't hang the app; pass the rest through to ours.
    let stdout = child.stdout.take().ok_or("The engine has no stdout.")?;
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut lines = BufReader::new(stdout).lines();
        let _ = tx.send(lines.next());
        for line in lines.map_while(Result::ok) {
            println!("[engine] {line}");
        }
    });
    let first = match rx.recv_timeout(START_TIMEOUT) {
        Ok(Some(Ok(line))) => line,
        _ => {
            let _ = child.kill();
            return Err("The engine didn't say which port it's on.".into());
        }
    };
    let port = serde_json::from_str::<serde_json::Value>(&first)
        .ok()
        .and_then(|v| v.get("port")?.as_u64())
        .and_then(|p| u16::try_from(p).ok())
        .filter(|p| *p > 0);
    match port {
        Some(port) => Ok((EngineInfo { port, token }, child, stdin)),
        None => {
            let _ = child.kill();
            Err("The engine's first line wasn't its port.".into())
        }
    }
}

/// Close the engine's stdin (it exits by itself), then make sure: kill it if it's still there, and reap it.
fn stop_engine(engine: &Engine) {
    if let Some((mut child, stdin)) = engine.process.lock().ok().and_then(|mut p| p.take()) {
        drop(stdin);
        for _ in 0..20 {
            if matches!(child.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let engine = match start_engine() {
                Ok((info, child, stdin)) => Engine { info: Ok(info), process: Mutex::new(Some((child, stdin))) },
                Err(e) => {
                    eprintln!("[shell] {e}");
                    Engine { info: Err(e), process: Mutex::new(None) }
                }
            };
            app.manage(engine);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![engine_info])
        .build(tauri::generate_context!())
        .expect("the app couldn't start");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            stop_engine(&handle.state::<Engine>());
        }
    });
}
