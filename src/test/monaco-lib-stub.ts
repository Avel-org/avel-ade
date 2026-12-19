// Stand-in for src/features/editor/monaco.ts in tests: no workers, no theme, just the few names the code view uses.
export const defineAvelTheme = () => {}
export const monaco = { Range: class {}, editor: {} }
