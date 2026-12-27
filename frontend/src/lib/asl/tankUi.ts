import { formatSigned } from '@/lib/asl/util'
import { stripHtml } from '@/lib/asl/units'
import type { AslAmmo, AslUnit, AslVehicle } from '@/types/asl'
import type { TankToHitAppliedRow } from '@/lib/asl/tankToHit'

/** Parse a vehicle's target-size field, falling back to 0 when absent or non-integer. */
export function parseVehicleTargetSize(unit: AslVehicle): number {
  const raw = stripHtml(unit.fields.size ?? '').trim()
  const parsed = Number(raw)
  return raw !== '' && Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : 0
}

/** Plain warning when a vehicle's target-size field cannot be read exactly. */
export function vehicleTargetSizeWarning(unit: AslVehicle | null): string | null {
  if (!unit) return null
  const raw = stripHtml(unit.fields.size ?? '').trim()
  if (raw === '') return 'Target size is not listed for this vehicle; using 0.'
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return `Target size "${raw}" could not be read; using 0.`
  }
  return null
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
