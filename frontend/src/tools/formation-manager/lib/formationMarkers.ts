import type { FormationMsrBlockedLevel } from '@/tools/formation-manager/types'

/** Short MSR badge label: MSR (Complete), MSR1 (Blocked Level 1), MSR2 (Blocked Level 2). */
export function formationMsrShortLabel(level: FormationMsrBlockedLevel): string {
  switch (level) {
    case 1:
      return 'MSR1'
    case 2:
      return 'MSR2'
    default:
      return 'MSR'
  }
}

/** Full accessible MSR label with its blocked level name. */
export function formationMsrFullLabel(level: FormationMsrBlockedLevel): string {
  switch (level) {
    case 1:
      return 'MSR: Blocked Level 1'
    case 2:
      return 'MSR: Blocked Level 2'
    default:
      return 'MSR: Complete'
  }
}

const MSR_COLOUR_CLASSES: Record<
  FormationMsrBlockedLevel,
  { badge: string; control: string }
> = {
  0: {
    badge: 'bg-emerald-500/15 text-emerald-400',
    control: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400',
  },
  1: {
    badge: 'bg-amber-500/15 text-amber-400',
    control: 'border-amber-500/60 bg-amber-500/15 text-amber-400',
  },
  2: {
    badge: 'bg-red-500/15 text-red-400',
    control: 'border-red-500/60 bg-red-500/15 text-red-400',
  },
}

/** Colour classes for a read-only MSR badge. */
export function formationMsrBadgeClass(level: FormationMsrBlockedLevel): string {
  return MSR_COLOUR_CLASSES[level].badge
}

/** Colour classes for an interactive MSR control/button. */
export function formationMsrControlClass(level: FormationMsrBlockedLevel): string {
  return MSR_COLOUR_CLASSES[level].control
}

/** Cycle Complete → Blocked Level 1 → Blocked Level 2 → Complete. */
export function nextFormationMsrBlockedLevel(
  level: FormationMsrBlockedLevel,
): FormationMsrBlockedLevel {
  if (level === 0) return 1
  if (level === 1) return 2
  return 0
}
