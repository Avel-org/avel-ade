/**
 * Whether a path matches any of the work order's globs (`**` is any depth, `*` is within one folder). The engine's
 * `fence` module will use the same rules as Gate 3, so the ADE and the factory agree on what's owned and protected.
 */
export function matchesGlob(path: string, patterns: readonly string[]) {
  return patterns.some((p) => toRegExp(p).test(path))
}

const toRegExp = (glob: string) =>
  new RegExp(
    '^' +
      glob
        .split('**')
        .map((part) =>
          part
            .split('*')
            .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('[^/]*'),
        )
        .join('.*') +
      '$',
  )
