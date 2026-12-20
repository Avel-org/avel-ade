import { Braces, File, FileCode2, FileCog, FileText, FlaskConical, Image, Lock, Palette } from 'lucide-react'

import { cn } from '@/lib/utils'

/** Which mark a file gets, from its name: tests, code, data, docs, styles, config, images. */
function iconFor(name: string) {
  if (/\.(spec|test)\.[cm]?[jt]sx?$/.test(name)) return FlaskConical
  if (/\.[cm]?[jt]sx?$/.test(name)) return FileCode2
  if (/\.json[c5]?$/.test(name)) return Braces
  if (/\.(md|mdx|txt)$/.test(name)) return FileText
  if (/\.(css|scss)$/.test(name)) return Palette
  if (/\.(ya?ml|toml|ini)$|^\.|rc$/.test(name)) return FileCog
  if (/\.(png|jpe?g|svg|gif|webp|ico)$/.test(name)) return Image
  return File
}

/**
 * A file's kind as a small mark, the same in the file tree and the editor's tabs. Shape, not colour, tells them apart.
 * `locked` shows the lock instead: a protected file nobody on the device may change.
 */
export function FileIcon({ name, locked, className }: { name: string; locked?: boolean; className?: string }) {
  const cls = cn('size-3.5 shrink-0 text-muted-foreground', className)
  if (locked) return <Lock role="img" aria-label="protected" className={cls} />
  const Icon = iconFor(name.slice(name.lastIndexOf('/') + 1))
  return <Icon aria-hidden="true" className={cls} />
}
