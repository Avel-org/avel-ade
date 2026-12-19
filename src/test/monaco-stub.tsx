// jsdom can't run Monaco; tests get a plain read-only textarea with the same value.
export default function Editor({ value, options }: { value?: string; options?: { ariaLabel?: string } }) {
  return <textarea aria-label={options?.ariaLabel} value={value} readOnly />
}
export const loader = { config: () => {} }
