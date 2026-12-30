import { formatNation } from '@/tools/tank/lib/units'

/** Nationality-code fallback badge shown when a counter thumbnail is unavailable. */
export interface AslNationCounterBadge {
  code: string
  toneClass: string
  accessibleLabel: string
}

const NATION_BADGES: Readonly<Record<string, { code: string; toneClass: string }>> = {
  german: { code: 'GE', toneClass: 'bg-blue-700 text-white' },
  us: { code: 'US', toneClass: 'bg-emerald-700 text-white' },
  british: { code: 'BR', toneClass: 'bg-amber-600 text-amber-950' },
  russian: { code: 'RU', toneClass: 'bg-red-700 text-white' },
  japanese: { code: 'JP', toneClass: 'bg-rose-700 text-white' },
  italian: { code: 'IT', toneClass: 'bg-green-700 text-white' },
  french: { code: 'FR', toneClass: 'bg-sky-700 text-white' },
  chinese: { code: 'CN', toneClass: 'bg-orange-700 text-white' },
  allied: { code: 'AL', toneClass: 'bg-slate-700 text-white' },
  belgian: { code: 'BE', toneClass: 'bg-yellow-400 text-yellow-950' },
  danish: { code: 'DA', toneClass: 'bg-red-900 text-white' },
  dutch: { code: 'NL', toneClass: 'bg-orange-500 text-orange-950' },
  polish: { code: 'PL', toneClass: 'bg-pink-700 text-white' },
  yugoslav: { code: 'YU', toneClass: 'bg-indigo-700 text-white' },
}

function deriveNationCode(nation: string): string {
  const words = formatNation(nation)
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '')
  if (words.length === 0) return '?'
  if (words.length >= 2) {
    return `${words[0]!.charAt(0)}${words[1]!.charAt(0)}`.toUpperCase()
  }
  return words[0]!.slice(0, 2).toUpperCase()
}

/** Map a raw nation value to a compact coloured fallback badge. */
export function counterBadgeForNation(nation: string): AslNationCounterBadge {
  const known = NATION_BADGES[nation.trim().toLowerCase()]
  const label = formatNation(nation)
  return {
    code: known?.code ?? deriveNationCode(nation),
    toneClass: known?.toneClass ?? 'bg-slate-500 text-white',
    accessibleLabel: label === '' ? 'Counter unavailable' : `${label} counter unavailable`,
  }
}
