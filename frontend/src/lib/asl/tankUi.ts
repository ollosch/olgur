import { formatSigned } from '@/lib/asl/util'
import type { AslAmmo, AslUnit, AslVehicle } from '@/types/asl'
import type { TankToHitAppliedRow } from '@/lib/asl/tankToHit'

/** Read a vehicle's normalized target-size value, falling back to 0 when absent. */
export function parseVehicleTargetSize(unit: AslVehicle): number {
  return unit.size.value ?? 0
}

/** Plain warning when a vehicle's target-size field cannot be read exactly. */
export function vehicleTargetSizeWarning(unit: AslVehicle | null): string | null {
  if (!unit) return null
  const raw = unit.size.raw.trim()
  if (unit.size.value !== null && !unit.size.nonstandard) return null
  if (unit.size.nonstandard) {
    return `Target size "${raw}" is non-standard; using ${unit.size.value ?? 0}.`
  }
  if (raw === '') return 'Target size is not listed for this vehicle; using 0.'
  return `Target size "${raw}" could not be read; using 0.`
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

/** Format an applied To Hit row amount (C3 basic number, otherwise signed). */
export function formatToHitRowAmount(row: TankToHitAppliedRow): string {
  return row.source === 'C3' ? String(row.amount) : formatSigned(row.amount)
}

/** Common unavailable-ammo reason shared by the Tank Tool tabs. */
export function ammoUnavailableNote(ammo: AslAmmo): string {
  return `${ammo} is not listed as available for this weapon.`
}

/** Squeeze-bore AP always uses the APCR table even when not listed in ammo notes. */
export function isSqueezeBoreAmmo(unit: AslUnit, ammo: AslAmmo): boolean {
  if (ammo !== 'APCR') return false
  const profile = unit.weaponProfile
  return (
    profile.barrel === 'extraLong' &&
    (profile.caliberMm === 28 || profile.caliberMm === 40)
  )
}

/** Whether a unit's profile lists (or squeeze-bore implies) the selected ammo. */
export function unitHasAmmo(unit: AslUnit, ammo: AslAmmo): boolean {
  if (!unit.weaponProfile.usable) return false
  if (isSqueezeBoreAmmo(unit, ammo)) return true
  return unit.weaponProfile.ammoAvailability[ammo] === true
}
