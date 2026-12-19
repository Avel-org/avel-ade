---
paths:
  - 'src/**/*.test.ts'
  - 'src/**/*.test.tsx'
---

# Tests

- Render the whole app with `renderApp()` from `src/test/render.tsx`, and click through it the way a person would.
- Find elements by role and accessible name. Test what the person sees, not component internals.
- No snapshots of whole pages.
