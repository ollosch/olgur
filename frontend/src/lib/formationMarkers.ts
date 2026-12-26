import type { FormationMsrBlockedLevel } from '@/types/formation'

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

/** Cycle Complete → Blocked Level 1 → Blocked Level 2 → Complete. */
export function nextFormationMsrBlockedLevel(
  level: FormationMsrBlockedLevel,
): FormationMsrBlockedLevel {
  if (level === 0) return 1
  if (level === 1) return 2
  return 0
}
