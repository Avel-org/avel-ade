import { FILES } from '@/demo/files'

// Iyo's 2-line idea for canRefund (lines 13–14 of window.ts, which hold the old code): compare exact times. The editor
// shows it, the Changes tab diffs it, and hand back commits it.
export const WINDOW = 'src/api/refunds/window.ts'
export const AT = 13
export const NEW = [
  '  // Compares exact times: 24 hours from booking, whatever the time zone.',
  '  return now.getTime() <= refundCutoff(booking).getTime();',
]

const windowText = FILES.find((f) => f.path === WINDOW)!.text
const OLD = windowText.split('\n').slice(AT - 1, AT - 1 + NEW.length)

/** The text with the fix's lines in place of the old ones. */
export function swap(text: string, lines: string[] = NEW) {
  const all = text.split('\n')
  all.splice(AT - 1, lines.length, ...lines)
  return all.join('\n')
}

/** The fix as a diff hunk: a line of context either side. */
export function hunk() {
  const all = windowText.split('\n')
  return [
    { kind: 'same' as const, n: AT - 1, text: all[AT - 2] },
    ...OLD.map((text, i) => ({ kind: 'del' as const, n: AT + i, text })),
    ...NEW.map((text, i) => ({ kind: 'add' as const, n: AT + i, text })),
    { kind: 'same' as const, n: AT + NEW.length, text: all[AT - 1 + NEW.length] },
  ]
}
