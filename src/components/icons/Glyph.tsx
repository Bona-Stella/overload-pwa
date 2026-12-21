import { glyphIcons } from './glyph-definitions.ts'
import { iconGlyphs } from './glyphs.ts'
import { Icon } from './Icon.tsx'

export function Glyph({ name }: { name: keyof typeof glyphIcons }) {
  return <Icon icon={glyphIcons[name]} data-glyph={name} width="1em" height="1em"
    fill={name === 'guide' || name === 'star' ? 'currentColor' : 'none'} />
}

// Retain the spoken plus prefix of existing add actions.
export function AddLabel({ children }: { children: string }) {
  return <span><Glyph name="add" /><span className="sr-only">+</span> {children}</span>
}

/** Only status slots contain these codes. Weekday labels stay text. */
export function StatusMark({ mark }: { mark?: string }) {
  switch (mark) {
    case iconGlyphs.check: return <Glyph name="check" />
    case iconGlyphs.partial: return <Glyph name="partial" />
    case iconGlyphs.close: return <Glyph name="close" />
    case iconGlyphs.unknown: return <Glyph name="help" />
    case '–': return <Glyph name="rest" />
    case '·': return <Glyph name="dot" />
    default: return mark
  }
}
