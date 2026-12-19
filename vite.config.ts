import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// The router plugin must come before the React plugin.
export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Tauri expects a fixed port and its own env prefix.
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  // Monaco is one big chunk by design (it ships with the desktop app, loaded from disk).
  build: { chunkSizeWarningLimit: 6000 },
  test: {
    // The UI's tests (jsdom) and the engine's (engine/vitest.config.ts, Node) run together.
    projects: [
      {
        extends: true,
        test: { name: 'ui', include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'] },
      },
      './engine',
    ],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Monaco needs a real browser; tests use a stand-in (src/test/monaco-stub.tsx).
    alias: [
      {
        find: '@monaco-editor/react',
        replacement: fileURLToPath(new URL('./src/test/monaco-stub.tsx', import.meta.url)),
      },
      {
        // matches the editor's own `./monaco` import and `@/features/editor/monaco`
        find: /^(?:@\/features\/editor\/|\.\/)monaco$/,
        replacement: fileURLToPath(new URL('./src/test/monaco-lib-stub.ts', import.meta.url)),
      },
    ],
  },
})
