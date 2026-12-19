// How the fake agent (fake-agent.ts) is told what to do. Kept apart so tests can import it without starting an agent.

import { fileURLToPath } from 'node:url'

/** The fake agent's entry point, to start as `node <path>`. */
export const FAKE_AGENT_PATH = fileURLToPath(new URL('./fake-agent.ts', import.meta.url))

export type FakeStep =
  | { readonly say: string }
  | { readonly plan: readonly string[] }
  | { readonly tool: string }
  | { readonly write: { readonly path: string; readonly text: string } }
  | { readonly read: string }
  | { readonly sleep: number }
  /** Says which of these environment variables it can see (to check nothing secret reaches an agent). */
  | { readonly env: readonly string[] }
  /**
   * Fails here. `exit`: the process is killed (SIGKILL). `session`: the prompt fails and the session is lost, but the
   * process lives. `hang`: it stops answering, alive but silent. Happens the first `times` times this step is reached
   * (default 1; 0 means every time). With `redo`, it first forgets that it finished the step before, as an agent
   * killed before saving its progress would, so after a resend it does that step again.
   */
  | { readonly crash: 'exit' | 'session' | 'hang'; readonly times?: number; readonly redo?: boolean }

export type FakeAgentConfig = {
  readonly stateDir: string
  /** How it comes back after a crash: `resume` (session/resume), `load` (session/load, with replay) or `none`. */
  readonly sessions: 'resume' | 'load' | 'none'
  /** Leaves messageId off its message chunks, as the protocol allows and some real agents do. Default false. */
  readonly noMessageIds?: boolean
  /**
   * Serves ACP over TCP on 127.0.0.1 instead of stdio, as a remote agent would: prints `LISTENING <port>` and takes any
   * number of connections, one after another. Its sessions and turns outlive a dropped connection.
   */
  readonly listen?: boolean
  /**
   * What a turn does when its connection drops (listen mode). `stop` (default): it stops at the next step and carries
   * on from there when the prompt is resent. `carry_on`: it finishes the turn anyway; what it says meanwhile reaches
   * nobody, but stays in its history.
   */
  readonly whenDisconnected?: 'stop' | 'carry_on'
  /** Refuses a prompt longer than this many characters, as a real agent refuses one past its context. */
  readonly maxPromptChars?: number
  /** The steps for each prompt, by its text. A recap prompt (text starting "Recap:") just answers "Caught up." */
  readonly script: Readonly<Record<string, readonly FakeStep[]>>
}
