/**
 * Presentation-only style tokens shared with the backend table validator.
 * Unknown tokens are ignored; meaning never comes from a style.
 */
export const TABLE_STYLE_CLASSES: Record<string, string> = {
  red: 'text-red-400',
  orange: 'text-orange-400',
  amber: 'text-amber-400',
  yellow: 'text-yellow-400',
  lime: 'text-lime-400',
  green: 'text-green-400',
  emerald: 'text-emerald-400',
  teal: 'text-teal-400',
  cyan: 'text-cyan-400',
  sky: 'text-sky-400',
  blue: 'text-blue-400',
  indigo: 'text-indigo-400',
  violet: 'text-violet-400',
  purple: 'text-purple-400',
  fuchsia: 'text-fuchsia-400',
  pink: 'text-pink-400',
  rose: 'text-rose-400',
  gray: 'text-gray-400',
  muted: 'text-muted-foreground',
}

export function tableStyleClass(style: string | undefined): string {
  if (!style) return ''
  return TABLE_STYLE_CLASSES[style] ?? ''
}
