import claudeColor from '@lobehub/icons-static-svg/icons/claude-color.svg'
import claudeCodeColor from '@lobehub/icons-static-svg/icons/claudecode-color.svg'
import codexColor from '@lobehub/icons-static-svg/icons/codex-color.svg'
import cursorMono from '@lobehub/icons-static-svg/icons/cursor.svg'
import deepseekColor from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import geminiColor from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import geminiCliColor from '@lobehub/icons-static-svg/icons/geminicli-color.svg'
import copilotMono from '@lobehub/icons-static-svg/icons/githubcopilot.svg'
import grokMono from '@lobehub/icons-static-svg/icons/grok.svg'
import kimiColor from '@lobehub/icons-static-svg/icons/kimi-color.svg'
import mistralColor from '@lobehub/icons-static-svg/icons/mistral-color.svg'
import openaiMono from '@lobehub/icons-static-svg/icons/openai.svg'
import opencodeMono from '@lobehub/icons-static-svg/icons/opencode.svg'
import qwenColor from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import { SquareTerminal } from 'lucide-react'

import { cn } from '@/lib/utils'

// The real marks of the tools agents run in, and of the models they use, in their own colours, so you know Claude Code
// from Codex from Gemini CLI at a glance. From Lobe Icons (`@lobehub/icons-static-svg`, MIT); each mark stays its
// owner's trademark, used only to name the tool or model. Only the marks imported here are bundled.
// A mark that is one colour by design (OpenAI, Grok, Cursor…) is drawn in the theme's ink, so it shows in light and dark.
// The marks never stand for a state: in AVEL, the accent still only means "needs you".

type Mark = { src: string; mono?: boolean }

const TOOLS: Record<string, Mark> = {
  'Claude Code': { src: claudeCodeColor },
  Codex: { src: codexColor },
  'Gemini CLI': { src: geminiCliColor },
  'Qwen Code': { src: qwenColor },
  'Kimi CLI': { src: kimiColor },
  OpenCode: { src: opencodeMono, mono: true },
  Cursor: { src: cursorMono, mono: true },
  'GitHub Copilot': { src: copilotMono, mono: true },
}

const MODELS: [RegExp, Mark][] = [
  [/^(claude|sonnet|opus|haiku)/i, { src: claudeColor }],
  [/^(gpt|o\d|codex)/i, { src: openaiMono, mono: true }],
  [/^gemini/i, { src: geminiColor }],
  [/^qwen/i, { src: qwenColor }],
  [/^kimi/i, { src: kimiColor }],
  [/^deepseek/i, { src: deepseekColor }],
  [/^(mistral|codestral|devstral)/i, { src: mistralColor }],
  [/^grok/i, { src: grokMono, mono: true }],
]

function Glyph({ mark, size, className }: { mark?: Mark; size: number; className?: string }) {
  const box = { width: size, height: size }
  if (!mark) return <SquareTerminal aria-hidden="true" className={cn('shrink-0', className)} style={box} />
  if (mark.mono)
    // One-colour marks take the text colour: the file is a mask, painted with currentColor.
    return (
      <span
        aria-hidden="true"
        className={cn('inline-block shrink-0 bg-current', className)}
        style={{ ...box, mask: `url("${mark.src}") center / contain no-repeat` }}
      />
    )
  return (
    <img alt="" aria-hidden="true" src={mark.src} className={cn('shrink-0', className)} style={box} draggable={false} />
  )
}

/** The mark of the tool an agent runs in (Claude Code, Codex, Gemini CLI…); a terminal glyph for any other. */
export function ProviderIcon({ tool, size = 14, className }: { tool?: string; size?: number; className?: string }) {
  return <Glyph mark={tool ? TOOLS[tool] : undefined} size={size} className={className} />
}

/** The mark of a model's maker, from the model's name (Sonnet 5.5 → Claude, GPT-5.6 → OpenAI). */
export function ModelIcon({ model, size = 14, className }: { model?: string; size?: number; className?: string }) {
  const mark = model ? MODELS.find(([re]) => re.test(model))?.[1] : undefined
  return <Glyph mark={mark} size={size} className={className} />
}
