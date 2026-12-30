import type { AslAmmo, AslUnit } from '@/tools/tank/types'

/** Whether a unit is a mortar ordnance (non-gun To Kill attacker). */
export function isMortarUnit(unit: AslUnit): boolean {
  return (
    unit.kind === 'ordnance' &&
    (/\bMTR\b/i.test(unit.type) || /mortar/i.test(unit.name))
  )
}

/** Normalize a range text input to a non-negative whole number of hexes. */
export function parseRangeInput(raw: string): number {
  const parsed = Number(raw)
  return raw.trim() === '' || !Number.isFinite(parsed) ? 0 : Math.max(0, Math.trunc(parsed))
}

/** Step a range value without going below 0 hexes. */
export function stepRangeValue(current: number, delta: number): number {
  const base = Number.isFinite(current) ? Math.trunc(current) : 0
  return Math.max(0, base + delta)
}

/** Common unavailable-ammo reason shared by the Tank Tool tabs. */
export function ammoUnavailableNote(ammo: AslAmmo): string {
  return `${ammo} is not listed as available for this weapon.`
}

