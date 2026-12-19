import { defineConfig } from 'vitest/config'

// The engine runs in Node, not a browser: no jsdom, no Monaco stand-in.
export default defineConfig({
  test: {
    name: 'engine',
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
})
