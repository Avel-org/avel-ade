/** AVEL's mark: an A whose crossbar runs out to a tick. */
export function AvelMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
      <path d="M8 42 L21.5 7 h5 L40 42" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinejoin="miter" />
      <rect x="13" y="27" width="33" height="5" fill="currentColor" />
      <rect x="42" y="24" width="4" height="11" fill="currentColor" />
    </svg>
  )
}
