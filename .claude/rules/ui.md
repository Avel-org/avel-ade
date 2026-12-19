---
paths:
  - 'src/components/**'
  - 'src/features/**/*.tsx'
  - 'src/styles/**'
---

# UI

- Restyle shadcn components in place, with the tokens in `src/styles/app.css`. Don't add default shadcn styling.
- Build features from `src/components/ui`: no raw `<button>`, `<input>`, `<textarea>` or `<table>` in a feature, and no
  hand-typed text size (`text-[13px]`). Sizes come from the scale: `text-label` (11px, uppercase mono only), `text-xs`
  (12), `text-ui` (13), `text-sm` (14) and up. `src/primitives.test.ts` checks both and lists the few exceptions.
- Every icon-only button has an accessible name (`aria-label`), and decorative icons are `aria-hidden`.
- Status is never shown by colour alone: there's always text or a shape with it.
- On glass, body text keeps 7:1 contrast and secondary text 5:1. If a change touches a theme, a wallpaper or a glass
  constant, run `npm run glass`; a test says so if you forget.
- Using the `needs` accent in a new file means adding that file to `src/accent.test.ts`, with the reason.
