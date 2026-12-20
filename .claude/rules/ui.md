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
- Text over an image: body text keeps 7:1 contrast and every other text colour 4.5:1. After any change to a theme, an
  image, a text or code colour, or a backdrop constant, run `npm run glass`; a test says so if you forget.
- Hairlines: a line only where an edge does work (a dock's edge, above the composer, the editor/output split, a sheet's
  header and footer), in `border-line-row`, never `border-border`. Group rows with space or a faint tint.
  `src/hairlines.test.ts` holds each file to its count.
- The desk follows Warp: workspace, the agent's stream with one input, the code. New chrome goes into a dock, the
  chips under the input or the palette, never a new bar across the window (the desk test counts `data-bar`). Agent
  output is blocks of text, not cards or bubbles; every run or check says `local · not verified` unless the factory
  signed it. No lamps, agent avatars or characters, or visible panel titles on the desk. An agent is its name and its
  tool's mark (`AgentMark`).
- Using the `needs` accent in a new file means adding that file to `src/accent.test.ts`, with the reason.
