<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import TankAttackConditionsControls from '@/components/tank/TankAttackConditionsControls.vue'
import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
} from '@/lib/asl/tankToHit'
import type {
  TankToHitAppliedRow,
  TankToHitAttackerProfile,
  TankToHitResult,
  TankToHitValidation,
} from '@/lib/asl/tankToHit'
import {
  buildToKillAttackerFromUnit,
  lookupTankBasicTk,
  parseTankArmor,
} from '@/lib/asl/toKill'
import type { TankToKillAttacker } from '@/lib/asl/toKill'
import { deriveUnitThColor, parseAslUnits, stripHtml } from '@/lib/asl/units'
import { formatProbability } from '@/lib/twoD6'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/stores/tankTool'
import type {
  AslAmmo,
  AslBarrel,
  AslGunType,
  AslThColor,
  AslThColorDerivation,
  AslTargetType,
  AslUnit,
  AslVehicle,
  AslWeaponKind,
} from '@/types/asl'
import type { TableDocument } from '@/types/table'

const contentStore = useContentStore()
const store = useTankToolStore()

const AMMO_OPTIONS: ReadonlyArray<{ id: AslAmmo; label: string }> = [
  { id: 'AP', label: 'AP' },
  { id: 'APCR', label: 'APCR' },
  { id: 'APDS', label: 'APDS' },
  { id: 'HEAT', label: 'HEAT' },
  { id: 'HE', label: 'HE' },
  { id: 'SMOKE', label: 'SMOKE' },
]

const BARREL_OPTIONS: ReadonlyArray<{ id: AslBarrel; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'short', label: 'Short (*)' },
  { id: 'long', label: 'Long (L)' },
  { id: 'extraLong', label: 'Extra long (LL)' },
]

const GUN_TYPE_OPTIONS: ReadonlyArray<{ id: AslGunType; label: string }> = [
  { id: 't', label: 'T' },
  { id: 'st', label: 'ST' },
  { id: 'nt', label: 'NT' },
]

const WEAPON_KIND_OPTIONS: ReadonlyArray<{ id: AslWeaponKind; label: string }> = [
  { id: 'gun', label: 'Gun' },
  { id: 'mg', label: 'MG' },
  { id: 'latw', label: 'LATW' },
]

const TARGET_TYPE_OPTIONS: ReadonlyArray<{ id: AslTargetType; label: string }> = [
  { id: 'vehicle', label: 'Vehicle' },
  { id: 'infantry', label: 'Infantry (Other)' },
  { id: 'area', label: 'Area' },
]

const units = computed<AslUnit[]>(() =>
  parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance),
)
const vehicles = computed<AslVehicle[]>(() =>
  units.value.filter((unit): unit is AslVehicle => unit.kind === 'vehicle'),
)

const attackerUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === store.toHit.profile.attackerId) ?? null,
)
const targetUnit = computed<AslVehicle | null>(
  () => vehicles.value.find((unit) => unit.id === store.toHit.targetId) ?? null,
)

const selectedUnitBase = computed(() =>
  attackerUnit.value ? buildAttackerProfileFromUnit(attackerUnit.value) : null,
)
const isMortarAttacker = computed(
  () => selectedUnitBase.value?.profile.isMortar === true,
)

const tableDatum = computed(
  () => contentStore.activeTables.find((datum) => datum.slug === 'to-hit') ?? null,
)
const tableDoc = computed<TableDocument | null>(() =>
  tableDatum.value ? (tableDatum.value.content as unknown as TableDocument) : null,
)
const tableModuleId = computed<string | null>(() => tableDatum.value?.module_id ?? null)

const effectiveTargetType = computed<AslTargetType>(() =>
  isMortarAttacker.value ? 'area' : store.toHit.targetType,
)

const derivedBase = computed(() =>
  attackerUnit.value
    ? buildAttackerProfileFromUnit(attackerUnit.value, {
        targetType: effectiveTargetType.value,
        captured: store.toHit.conditions.captured,
        nonQualified: store.toHit.conditions.nonQualified,
      })
    : null,
)

const derivedUnitColor = computed<AslThColor | null>(() =>
  attackerUnit.value
    ? deriveUnitThColor(attackerUnit.value, {
        targetType: effectiveTargetType.value,
        captured: store.toHit.conditions.captured,
        nonQualified: store.toHit.conditions.nonQualified,
      }).color
    : null,
)

const lastDerivedColor = ref<AslThColor | null>(null)

watch(
  [
    () => attackerUnit.value?.id ?? null,
    () => effectiveTargetType.value,
    () => store.toHit.conditions.captured,
    () => store.toHit.conditions.nonQualified,
  ],
  ([unitId]) => {
    const derived = derivedUnitColor.value
    if (!unitId || derived === null) {
      lastDerivedColor.value = derived
      return
    }
    const previous = lastDerivedColor.value
    const current = store.toHit.profile.thColor
    if (current === null) {
      store.toHit.profile.thColor = derived
    } else if (previous !== null && current === previous && current !== derived) {
      store.toHit.profile.thColor = derived
    }
    lastDerivedColor.value = derived
  },
  { immediate: true },
)

watch(
  () => [isMortarAttacker.value, store.toHit.targetType] as const,
  ([mortar, targetType]) => {
    if (mortar && targetType !== 'area') {
      store.toHit.targetType = 'area'
      store.toHit.targetId = null
      enforceAreaConditions()
    }
  },
  { immediate: true },
)

function enforceAreaConditions(): void {
  const conditions = store.toHit.conditions
  conditions.sameHex = false
  conditions.targetMoving = false
  conditions.defensiveFirstFire = false
  conditions.ffnam = false
  conditions.ffmo = false
  conditions.targetMpSpent = 'other'
  conditions.deliberateImmobilization = false
  conditions.caChanged = false
  conditions.caHexspines = 0
  conditions.tem = 0
}

const effectiveThColor = computed<AslThColor | null>(() => {
  if (effectiveTargetType.value === 'area') return 'red'
  if (attackerUnit.value) {
    return (
      store.toHit.profile.thColor ??
      derivedBase.value?.profile.thColor ??
      null
    )
  }
  return store.toHit.profile.thColor ?? null
})

const thColorDerivation = computed<AslThColorDerivation | null>(() => {
  const base = derivedBase.value
  if (!attackerUnit.value || !base) return null
  const baseColor = base.profile.thColor ?? null
  const current = store.toHit.profile.thColor
  if (
    effectiveTargetType.value !== 'area' &&
    current !== null &&
    current !== baseColor
  ) {
    return {
      color: current,
      reasons: ['TH colour manually overridden.'],
      verifyNote: null,
    }
  }
  return base.thColorDerivation
})

const effectiveProfile = computed<TankToHitAttackerProfile>(() => {
  const profile = store.toHit.profile
  const baseMetadata = derivedBase.value?.profile ?? null
  const metadata: Partial<TankToHitAttackerProfile> = baseMetadata
    ? {
        isMortar: baseMetadata.isMortar,
        isIndirectFire: baseMetadata.isIndirectFire,
        usesIfe: baseMetadata.usesIfe,
        isIfe: baseMetadata.isIfe,
        hasIfe: baseMetadata.hasIfe,
        hasNoAp: baseMetadata.hasNoAp,
        hasNoHe: baseMetadata.hasNoHe,
        requiresButtonedUp: baseMetadata.requiresButtonedUp,
        ammoAvailability: baseMetadata.ammoAvailability,
      }
    : {}
  return {
    attackerId: attackerUnit.value?.id ?? null,
    caliberMm: profile.caliberMm,
    barrel: profile.barrel,
    gunType: profile.gunType,
    stabilized: profile.stabilized,
    weaponKind: profile.weaponKind,
    ammo: profile.ammo,
    thColor: effectiveThColor.value,
    ...metadata,
  }
})

const profileOverrideFields = computed<string[]>(() => {
  const base = derivedBase.value?.profile
  if (!attackerUnit.value || !base) return []
  const profile = store.toHit.profile
  const fields: string[] = []
  if (profile.caliberMm !== base.caliberMm) fields.push('Caliber')
  if (profile.barrel !== base.barrel) fields.push('Barrel')
  if (profile.gunType !== base.gunType) fields.push('Gun type')
  if (profile.stabilized !== base.stabilized) fields.push('Stabilized')
  if (profile.weaponKind !== base.weaponKind) fields.push('Weapon kind')
  if (profile.ammo !== base.ammo) fields.push('Ammo')
  const baseColor = base.thColor ?? null
  if ((effectiveThColor.value ?? null) !== baseColor) fields.push('TH colour')
  return fields
})

const unitUnusableReason = computed<string | null>(() => {
  const unit = attackerUnit.value
  if (!unit || unit.weaponProfile.usable) return null
  return unit.weaponProfile.unusableReason
})

const ammoAvailability = computed(
  () => derivedBase.value?.profile.ammoAvailability ?? null,
)
const hasUnavailableAmmo = computed(() => {
  const availability = ammoAvailability.value
  if (!availability) return false
  return AMMO_OPTIONS.some((option) => !availability[option.id])
})
const ammoOverride = ref(false)

function isAmmoDisabled(ammo: AslAmmo): boolean {
  const availability = ammoAvailability.value
  if (!availability || ammoOverride.value) return false
  if (availability[ammo]) return false
  return store.toHit.profile.ammo !== ammo
}

function ammoUnavailableNote(ammo: AslAmmo): string {
  return `${ammo} is not listed as available for this weapon.`
}

const colourReasons = computed<string[]>(() => {
  if (effectiveTargetType.value === 'area') {
    return ['Area Target Type always uses the red Basic TH# (C.3.3).']
  }
  if (!attackerUnit.value) {
    return store.toHit.profile.thColor === null
      ? []
      : ['TH colour selected manually.']
  }
  return thColorDerivation.value?.reasons ?? []
})

const colourVerifyNote = computed<string | null>(() => {
  if (effectiveTargetType.value === 'area') return null
  if (!attackerUnit.value) return null
  return thColorDerivation.value?.verifyNote ?? null
})

const requiresManualColour = computed(
  () =>
    !attackerUnit.value &&
    effectiveTargetType.value !== 'area' &&
    store.toHit.profile.thColor === null,
)

const displayedThColor = computed<AslThColor | null>(() => {
  if (effectiveTargetType.value === 'area') return 'red'
  return effectiveThColor.value
})

const targetSizeNonstandard = computed(
  () => store.toHit.targetSize < -2 || store.toHit.targetSize > 2,
)

const targetSizeParseWarning = computed<string | null>(() => {
  const unit = targetUnit.value
  if (!unit) return null
  const raw = stripHtml(unit.fields.size ?? '').trim()
  if (raw === '') return 'Target size is not listed for this vehicle; using 0.'
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return `Target size "${raw}" could not be read; using 0.`
  }
  return null
})

function parseVehicleTargetSize(unit: AslVehicle): number {
  const raw = stripHtml(unit.fields.size ?? '').trim()
  const parsed = Number(raw)
  return raw !== '' && Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : 0
}

const caseGState = computed<{
  validation: TankToHitValidation | undefined
  unavailableReason: string | null
}>(() => {
  const targetType = effectiveTargetType.value
  const profile = effectiveProfile.value
  if (targetType === 'area') {
    return { validation: undefined, unavailableReason: 'Not with Area Target Type.' }
  }
  if (targetType !== 'vehicle') {
    return { validation: undefined, unavailableReason: 'Only against a Vehicle target.' }
  }
  if (profile.weaponKind === 'mg') {
    return { validation: undefined, unavailableReason: 'Not with MG.' }
  }
  if (profile.weaponKind === 'latw') {
    return { validation: undefined, unavailableReason: 'Not with LATW.' }
  }
  if (profile.weaponKind !== 'gun') {
    return {
      validation: undefined,
      unavailableReason: 'Requires a Gun/ordnance attack.',
    }
  }
  if (profile.isIndirectFire) {
    return { validation: undefined, unavailableReason: 'Not with Indirect Fire.' }
  }
  if (profile.usesIfe || profile.isIfe) {
    return { validation: undefined, unavailableReason: 'Not with IFE.' }
  }
  if (store.toHit.conditions.hullDown) {
    return { validation: undefined, unavailableReason: 'Not against a Hull Down target.' }
  }
  if (store.toHit.conditions.targetImmobilized) {
    return {
      validation: undefined,
      unavailableReason: 'Not against an immobilized target.',
    }
  }
  if (store.toHit.range > 6) {
    return { validation: undefined, unavailableReason: 'Range must be 6 hexes or less.' }
  }
  if (!targetUnit.value) {
    return {
      validation: undefined,
      unavailableReason: 'Select a target vehicle to validate Deliberate Immobilization.',
    }
  }

  const armor = parseTankArmor(targetUnit.value.fields.af, targetUnit.value.fields.ta)
  if (!armor.supported) {
    return {
      validation: undefined,
      unavailableReason:
        armor.issues[0]?.message ?? 'Target armor data cannot be interpreted.',
    }
  }
  const hullValues = [armor.frontHull, armor.sideHull, armor.rearHull].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value),
  )
  if (hullValues.length === 0) {
    return {
      validation: undefined,
      unavailableReason: 'Target has no armored hull value.',
    }
  }
  const targetLowestHullAf = Math.min(...hullValues)

  if (!Number.isInteger(profile.caliberMm) || profile.caliberMm <= 0) {
    return {
      validation: undefined,
      unavailableReason: 'Caliber must be a positive whole number of millimetres.',
    }
  }
  const attacker = buildGValidationAttacker(profile)
  const lookup = lookupTankBasicTk(attacker)
  if (!lookup.available || !lookup.lookup) {
    return {
      validation: undefined,
      unavailableReason:
        lookup.issue?.message ?? 'No Basic TK# available for this weapon and ammo.',
    }
  }
  const basicTk = lookup.lookup.basicTk
  const validation: TankToHitValidation = { basicTk, targetLowestHullAf }
  if (basicTk <= targetLowestHullAf) {
    return {
      validation,
      unavailableReason: `Basic TK# (${basicTk}) must exceed the target's lowest hull AF (${targetLowestHullAf}).`,
    }
  }
  return { validation, unavailableReason: null }
})

function buildGValidationAttacker(
  profile: TankToHitAttackerProfile,
): TankToKillAttacker {
  const unit = attackerUnit.value
  const base = unit ? buildToKillAttackerFromUnit(unit, { ammo: profile.ammo }) : null
  return {
    unitId: unit?.id ?? null,
    caliberMm: profile.caliberMm,
    barrel: profile.barrel,
    weaponKind: profile.weaponKind,
    ammo: profile.ammo,
    rawWeapon: base?.rawWeapon,
    nation: base?.nation ?? '',
    name: base?.name ?? '',
    special: base?.special ?? '',
    notes: base?.notes ?? '',
    ammoAvailability: base?.ammoAvailability ?? null,
    usable: true,
    unusableReason: null,
  }
}

const result = computed<TankToHitResult | null>(() => {
  const table = tableDoc.value
  if (!table) return null
  return calculateTankToHit(table, {
    profile: effectiveProfile.value,
    targetType: effectiveTargetType.value,
    targetSize: store.toHit.targetSize,
    range: store.toHit.range,
    conditions: store.toHit.conditions,
    validation: caseGState.value.validation,
    thColorDerivation: thColorDerivation.value,
  })
})

const caseGReasonForControls = computed<string | null>(() => {
  if (caseGState.value.unavailableReason) return caseGState.value.unavailableReason
  return (
    result.value?.disabledCases.find((disabled) => disabled.key === 'case-g')
      ?.reason ?? null
  )
})

const engineDisabledCases = computed(() => result.value?.disabledCases ?? [])

const breakdownOpen = ref(false)

function selectAttackerUnit(unit: AslUnit): void {
  const first = buildAttackerProfileFromUnit(unit, {
    targetType: effectiveTargetType.value,
    captured: store.toHit.conditions.captured,
    nonQualified: store.toHit.conditions.nonQualified,
  })
  let built = first
  if (first.profile.isMortar) {
    built = buildAttackerProfileFromUnit(unit, {
      targetType: 'area',
      captured: store.toHit.conditions.captured,
      nonQualified: store.toHit.conditions.nonQualified,
    })
    store.toHit.targetType = 'area'
    store.toHit.targetId = null
    enforceAreaConditions()
  }
  store.toHit.profile = {
    attackerId: unit.id,
    caliberMm: built.profile.caliberMm,
    barrel: built.profile.barrel,
    gunType: built.profile.gunType,
    stabilized: built.profile.stabilized,
    weaponKind: built.profile.weaponKind,
    ammo: built.profile.ammo,
    thColor: built.profile.thColor ?? null,
  }
  ammoOverride.value = false
}

function onAttackerSelect(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === '') {
    store.toHit.profile.attackerId = null
    store.toHit.profile.thColor = null
    ammoOverride.value = false
    return
  }
  const unit = units.value.find((candidate) => candidate.id === value)
  if (unit) selectAttackerUnit(unit)
}

function resetProfileToUnit(): void {
  const unit = attackerUnit.value
  if (!unit) return
  const built = buildAttackerProfileFromUnit(unit, {
    targetType: effectiveTargetType.value,
    captured: store.toHit.conditions.captured,
    nonQualified: store.toHit.conditions.nonQualified,
  })
  store.toHit.profile = {
    attackerId: unit.id,
    caliberMm: built.profile.caliberMm,
    barrel: built.profile.barrel,
    gunType: built.profile.gunType,
    stabilized: built.profile.stabilized,
    weaponKind: built.profile.weaponKind,
    ammo: built.profile.ammo,
    thColor: built.profile.thColor ?? null,
  }
  ammoOverride.value = false
  lastDerivedColor.value = derivedUnitColor.value
}

function onCaliberInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  store.toHit.profile.caliberMm =
    raw.trim() === '' || !Number.isFinite(parsed) ? 0 : parsed
}

function stepCaliber(delta: number): void {
  const current = Number.isFinite(store.toHit.profile.caliberMm)
    ? store.toHit.profile.caliberMm
    : 0
  store.toHit.profile.caliberMm = Math.max(0, current + delta)
}

function setBarrel(barrel: AslBarrel): void {
  store.toHit.profile.barrel = barrel
}

function setGunType(gunType: AslGunType): void {
  store.toHit.profile.gunType = gunType
}

function toggleStabilized(): void {
  store.toHit.profile.stabilized = !store.toHit.profile.stabilized
}

function setWeaponKind(weaponKind: AslWeaponKind): void {
  store.toHit.profile.weaponKind = weaponKind
}

function setAmmo(ammo: AslAmmo): void {
  if (isAmmoDisabled(ammo)) return
  store.toHit.profile.ammo = ammo
}

function toggleAmmoOverride(): void {
  ammoOverride.value = !ammoOverride.value
}

function onTargetSelect(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === '') {
    store.toHit.targetId = null
    return
  }
  const unit = vehicles.value.find((candidate) => candidate.id === value)
  if (!unit) return
  store.toHit.targetId = unit.id
  store.toHit.targetType = 'vehicle'
  store.toHit.targetSize = parseVehicleTargetSize(unit)
}

function setTargetType(type: AslTargetType): void {
  if (isMortarAttacker.value) return
  store.toHit.targetType = type
  if (type !== 'vehicle') store.toHit.targetId = null
  if (type === 'area') enforceAreaConditions()
}

function onTargetSizeInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  store.toHit.targetSize =
    raw.trim() === '' || !Number.isFinite(parsed) ? 0 : parsed
}

function stepTargetSize(delta: number): void {
  const current = Number.isFinite(store.toHit.targetSize)
    ? Math.trunc(store.toHit.targetSize)
    : 0
  store.toHit.targetSize = current + delta
}

function onRangeInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  store.toHit.range =
    raw.trim() === '' || !Number.isFinite(parsed)
      ? 0
      : Math.max(0, Math.trunc(parsed))
}

function stepRange(delta: number): void {
  const current = Number.isFinite(store.toHit.range)
    ? Math.trunc(store.toHit.range)
    : 0
  store.toHit.range = Math.max(0, current + delta)
}

function setThColor(color: AslThColor): void {
  if (effectiveTargetType.value === 'area' && color === 'black') return
  store.toHit.profile.thColor = color
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}

function rowValue(row: TankToHitAppliedRow): string {
  return row.source === 'C3' ? String(row.adjustment) : signed(row.adjustment)
}

function ruleLinkContent(row: TankToHitAppliedRow): string {
  if (row.ruleLinkTokens.length > 0) return row.ruleLinkTokens.join(' ')
  return row.ruleRefs.map((ref) => `{{L:${ref}}}`).join(' ')
}

function hasRuleLinks(row: TankToHitAppliedRow): boolean {
  return row.ruleLinkTokens.length > 0 || row.ruleRefs.length > 0
}
</script>

<template>
  <div
    data-test="tank-to-hit"
    class="@container/tank-to-hit flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <h2 class="sr-only">To Hit</h2>

    <div
      data-test="tank-to-hit-layout"
      class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 @min-[720px]/tank-to-hit:flex-row"
    >
      <div
        data-test="tank-to-hit-controls"
        class="flex min-w-0 flex-1 flex-col gap-3"
      >
        <section
          data-test="tank-to-hit-attacker"
          class="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-background p-3"
        >
          <h3 class="text-xs font-semibold text-foreground">Attacker</h3>
          <label class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">
              Vehicle / ordnance or manual profile
            </span>
            <select
              data-test="tank-to-hit-attacker-select"
              aria-label="Attacker"
              :value="store.toHit.profile.attackerId ?? ''"
              class="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              @change="onAttackerSelect"
            >
              <option value="">Manual profile</option>
              <option v-for="unit in units" :key="unit.id" :value="unit.id">
                {{ unit.name }} ({{ unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance' }})
              </option>
            </select>
          </label>

          <p
            v-if="unitUnusableReason"
            data-test="tank-to-hit-unusable-reason"
            class="rounded border border-destructive/40 bg-destructive/10 px-2 py-1 text-[11px] text-destructive"
          >
            {{ unitUnusableReason }} Manual profile fields below can be edited.
          </p>

          <div
            data-test="tank-to-hit-profile"
            class="flex flex-col gap-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-1">
              <span class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Weapon profile
              </span>
              <span
                v-if="attackerUnit"
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                {{ attackerUnit.name }}
              </span>
              <span
                v-else
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                Manual
              </span>
            </div>

            <div
              v-if="profileOverrideFields.length > 0"
              data-test="tank-to-hit-override-state"
              class="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-foreground"
            >
              <span>Manual overrides: {{ profileOverrideFields.join(', ') }}</span>
              <button
                type="button"
                data-test="tank-to-hit-reset-profile"
                class="inline-flex min-h-8 items-center justify-center rounded border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-muted"
                @click="resetProfileToUnit"
              >
                Reset to unit values
              </button>
            </div>

            <div class="grid grid-cols-1 gap-2 @min-[480px]/tank-to-hit:grid-cols-2">
              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">
                  Caliber (mm)
                </span>
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    data-test="tank-to-hit-caliber-decrement"
                    aria-label="Decrease caliber"
                    class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                    @click="stepCaliber(-1)"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    data-test="tank-to-hit-caliber"
                    aria-label="Caliber in millimetres"
                    :value="store.toHit.profile.caliberMm"
                    class="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    @input="onCaliberInput"
                  />
                  <button
                    type="button"
                    data-test="tank-to-hit-caliber-increment"
                    aria-label="Increase caliber"
                    class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                    @click="stepCaliber(1)"
                  >
                    +
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <span class="text-[10px] font-medium text-muted-foreground">Ammo</span>
                <div class="flex flex-wrap gap-1">
                  <button
                    v-for="option in AMMO_OPTIONS"
                    :key="option.id"
                    type="button"
                    :data-test="`tank-to-hit-ammo-${option.id}`"
                    :aria-pressed="store.toHit.profile.ammo === option.id ? 'true' : 'false'"
                    :disabled="isAmmoDisabled(option.id)"
                    :title="
                      isAmmoDisabled(option.id)
                        ? ammoUnavailableNote(option.id)
                        : undefined
                    "
                    class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                    :class="
                      store.toHit.profile.ammo === option.id
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                    "
                    @click="setAmmo(option.id)"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>
            </div>

            <p
              v-if="hasUnavailableAmmo"
              data-test="tank-to-hit-ammo-note"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              Some ammunition is not listed for this weapon. Use the override below
              to select it anyway.
            </p>
            <button
              v-if="hasUnavailableAmmo"
              type="button"
              data-test="tank-to-hit-ammo-override"
              :aria-pressed="ammoOverride ? 'true' : 'false'"
              class="inline-flex min-h-8 w-fit items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                ammoOverride
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="toggleAmmoOverride"
            >
              Allow unavailable ammo
            </button>

            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Barrel</span>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="option in BARREL_OPTIONS"
                  :key="option.id"
                  type="button"
                  :data-test="`tank-to-hit-barrel-${option.id}`"
                  :aria-pressed="store.toHit.profile.barrel === option.id ? 'true' : 'false'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    store.toHit.profile.barrel === option.id
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="setBarrel(option.id)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">
                Gun/turret type
              </span>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="option in GUN_TYPE_OPTIONS"
                  :key="option.id"
                  type="button"
                  :data-test="`tank-to-hit-gun-type-${option.id}`"
                  :aria-pressed="store.toHit.profile.gunType === option.id ? 'true' : 'false'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    store.toHit.profile.gunType === option.id
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="setGunType(option.id)"
                >
                  {{ option.label }}
                </button>
                <button
                  type="button"
                  data-test="tank-to-hit-stabilized"
                  :aria-pressed="store.toHit.profile.stabilized ? 'true' : 'false'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    store.toHit.profile.stabilized
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="toggleStabilized"
                >
                  Stabilized
                </button>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">
                Weapon kind
              </span>
              <div class="flex flex-wrap gap-1">
                <button
                  v-for="option in WEAPON_KIND_OPTIONS"
                  :key="option.id"
                  type="button"
                  :data-test="`tank-to-hit-weapon-kind-${option.id}`"
                  :aria-pressed="store.toHit.profile.weaponKind === option.id ? 'true' : 'false'"
                  class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    store.toHit.profile.weaponKind === option.id
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                  "
                  @click="setWeaponKind(option.id)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section
          data-test="tank-to-hit-target"
          class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3"
        >
          <h3 class="text-xs font-semibold text-foreground">Target, range &amp; TH colour</h3>

          <label class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">
              Target vehicle (optional)
            </span>
            <select
              data-test="tank-to-hit-target-select"
              aria-label="Target vehicle"
              :value="store.toHit.targetId ?? ''"
              :disabled="isMortarAttacker"
              class="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-1 focus:ring-ring"
              @change="onTargetSelect"
            >
              <option value="">Manual target</option>
              <option v-for="unit in vehicles" :key="unit.id" :value="unit.id">
                {{ unit.name }}
              </option>
            </select>
          </label>
          <p
            v-if="isMortarAttacker"
            data-test="target-type-mortar-note"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            Mortar attacks use Area Target Type (C.3.3.3), so the vehicle target picker is
            disabled.
          </p>

          <div class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">Target type</span>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="option in TARGET_TYPE_OPTIONS"
                :key="option.id"
                type="button"
                :data-test="`tank-to-hit-target-type-${option.id}`"
                :aria-pressed="effectiveTargetType === option.id ? 'true' : 'false'"
                :disabled="isMortarAttacker && option.id !== 'area'"
                class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  effectiveTargetType === option.id
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="setTargetType(option.id)"
              >
                {{ option.label }}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 @min-[480px]/tank-to-hit:grid-cols-2">
            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Target size</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-test="tank-to-hit-target-size-decrement"
                  aria-label="Decrease target size"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepTargetSize(-1)"
                >
                  −
                </button>
                <input
                  type="number"
                  step="1"
                  data-test="tank-to-hit-target-size"
                  aria-label="Target size"
                  :value="store.toHit.targetSize"
                  class="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  @input="onTargetSizeInput"
                />
                <button
                  type="button"
                  data-test="tank-to-hit-target-size-increment"
                  aria-label="Increase target size"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepTargetSize(1)"
                >
                  +
                </button>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Range (hexes)</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-test="range-decrement"
                  aria-label="Decrease range"
                  :disabled="store.toHit.range <= 0"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                  @click="stepRange(-1)"
                >
                  −
                </button>
                <input
                  type="number"
                  min="0"
                  step="1"
                  data-test="tank-to-hit-range"
                  aria-label="Range in hexes"
                  :value="store.toHit.range"
                  class="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  @input="onRangeInput"
                />
                <button
                  type="button"
                  data-test="range-increment"
                  aria-label="Increase range"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepRange(1)"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <p
            v-if="targetSizeParseWarning"
            data-test="tank-to-hit-target-size-source-warning"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ targetSizeParseWarning }}
          </p>
          <p
            v-if="targetSizeNonstandard"
            data-test="tank-to-hit-target-size-warning"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            Target size {{ signed(store.toHit.targetSize) }} is outside the standard -2 to +2
            range.
          </p>

          <div class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">TH colour</span>
            <div class="flex flex-wrap gap-1">
              <button
                type="button"
                data-test="tank-to-hit-th-color-black"
                :aria-pressed="displayedThColor === 'black' ? 'true' : 'false'"
                :disabled="effectiveTargetType === 'area'"
                :title="
                  effectiveTargetType === 'area'
                    ? 'Area Target Type uses the red Basic TH#'
                    : undefined
                "
                class="inline-flex min-h-8 items-center justify-center rounded border px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  displayedThColor === 'black'
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="setThColor('black')"
              >
                Black
              </button>
              <button
                type="button"
                data-test="tank-to-hit-th-color-red"
                :aria-pressed="displayedThColor === 'red' ? 'true' : 'false'"
                class="inline-flex min-h-8 items-center justify-center rounded border px-3 text-[11px] font-medium transition-colors"
                :class="
                  displayedThColor === 'red'
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="setThColor('red')"
              >
                Red
              </button>
            </div>
            <p
              v-if="effectiveTargetType === 'area'"
              data-test="th-color-area-note"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              Area Target Type always uses the red Basic TH#.
            </p>
            <p
              v-if="requiresManualColour"
              data-test="th-color-required-note"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              Choose Black or Red to complete the result.
            </p>
            <p
              v-if="colourReasons.length > 0"
              data-test="th-color-derivation"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              {{ colourReasons.join(' ') }}
            </p>
            <p
              v-if="colourVerifyNote"
              data-test="th-color-verify"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              {{ colourVerifyNote }}
            </p>
          </div>
        </section>

        <TankAttackConditionsControls
          :conditions="store.toHit.conditions"
          :target-type="effectiveTargetType"
          :weapon-kind="store.toHit.profile.weaponKind"
          :caliber-mm="store.toHit.profile.caliberMm"
          :is-mortar="isMortarAttacker"
          :requires-buttoned-up="derivedBase?.profile.requiresButtonedUp ?? false"
          :disabled-cases="engineDisabledCases"
          :case-g-disabled-reason="caseGReasonForControls"
          :stabilized="store.toHit.profile.stabilized"
          show-stabilized
          @update:stabilized="store.toHit.profile.stabilized = $event"
        />
      </div>

      <div
        data-test="tank-to-hit-output"
        class="flex min-w-0 flex-col gap-3 @min-[720px]/tank-to-hit:w-80 @min-[720px]/tank-to-hit:shrink-0"
      >
        <div
          v-if="!tableDoc"
          data-test="tank-to-hit-table-unavailable"
          class="rounded-md border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground"
        >
          <h3 class="mb-1 text-sm font-semibold text-foreground">To Hit table unavailable</h3>
          <p>
            The active To Hit table is unavailable, so no Basic, Modified, or Final TH#
            can be derived. Load a System with the To Hit table content and try again.
          </p>
        </div>

        <template v-else-if="result">
          <div
            v-if="requiresManualColour || result.status === 'requires-color'"
            data-test="tank-to-hit-requires-color"
            class="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          >
            <h3 class="mb-1 text-sm font-semibold">Choose a TH colour</h3>
            <p>Select Black or Red in the TH colour control to complete the result.</p>
          </div>

          <div
            v-else-if="!result.available"
            data-test="tank-to-hit-result-unavailable"
            class="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
          >
            <h3 class="mb-1 text-sm font-semibold">Result unavailable</h3>
            <p>
              The current inputs do not produce a complete To Hit result. Review the
              warnings below; your inputs are unchanged.
            </p>
          </div>

          <div
            v-else
            data-test="tank-to-hit-result"
            class="rounded-md border border-border bg-background p-3"
          >
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-foreground">Final To Hit</h3>
              <span
                v-if="result.rangeBand"
                class="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                Range {{ result.rangeBand.label }}
              </span>
            </div>

            <div class="mb-3 rounded border border-primary/30 bg-primary/10 px-3 py-2 text-center">
              <p
                data-test="result-final-th"
                class="text-lg font-bold tabular-nums text-foreground"
              >
                Roll 2d6 ≤ {{ result.finalTh }}
              </p>
              <p class="text-[11px] text-muted-foreground">
                Hit probability
                <span
                  data-test="result-probability"
                  class="font-semibold text-foreground"
                >{{ formatProbability(result.probability ?? 0) }}</span>
              </p>
            </div>

            <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Basic TH#</dt>
                <dd data-test="result-basic-th" class="font-semibold tabular-nums text-foreground">
                  {{ result.basicTh }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">TH colour</dt>
                <dd
                  data-test="result-th-color"
                  class="font-semibold capitalize text-foreground"
                >
                  {{ result.thColor }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Gun/ammo adj.</dt>
                <dd data-test="result-c4-total" class="font-semibold tabular-nums text-foreground">
                  {{ signed(result.c4Total ?? 0) }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Modified TH#</dt>
                <dd
                  data-test="result-modified-th"
                  class="font-semibold tabular-nums text-foreground"
                >
                  {{ result.modifiedTh }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Total DRM</dt>
                <dd data-test="result-drm-total" class="font-semibold tabular-nums text-foreground">
                  {{ signed(result.drmTotal ?? 0) }}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <dt class="text-muted-foreground">Final TH#</dt>
                <dd class="font-semibold tabular-nums text-foreground">
                  {{ result.finalTh }}
                </dd>
              </div>
            </dl>

            <p
              v-if="result.motionFireSpecialDice"
              data-test="result-special-dice-note"
              class="mt-2 text-[10px] leading-snug text-muted-foreground"
            >
              Motion Fire uses the double-lower-dr roll; hit probability uses that special
              distribution.
            </p>

            <ul
              v-if="result.notes.length > 0"
              data-test="tank-to-hit-result-notes"
              class="mt-2 space-y-1 border-t border-border/70 pt-2 text-[11px] leading-snug text-muted-foreground"
            >
              <li v-for="note in result.notes" :key="note">{{ note }}</li>
            </ul>
          </div>

          <ul
            v-if="result.warnings.length > 0"
            data-test="tank-to-hit-warnings"
            class="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-foreground"
          >
            <li
              v-for="warning in result.warnings"
              :key="warning"
              data-test="tank-to-hit-warning"
            >
              {{ warning }}
            </li>
          </ul>

          <section class="rounded-md border border-border/70 bg-background">
            <button
              type="button"
              data-test="tank-to-hit-breakdown-toggle"
              :aria-expanded="breakdownOpen ? 'true' : 'false'"
              aria-controls="tank-to-hit-breakdown-panel"
              class="flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-xs font-semibold text-foreground hover:bg-muted/50"
              @click="breakdownOpen = !breakdownOpen"
            >
              <span>Calculation breakdown</span>
              <span class="text-muted-foreground">{{ breakdownOpen ? 'Hide' : 'Show' }}</span>
            </button>

            <div
              v-if="breakdownOpen"
              id="tank-to-hit-breakdown-panel"
              data-test="tank-to-hit-breakdown"
              class="border-t border-border/70 px-3 py-2"
            >
              <ul class="space-y-2">
                <li
                  v-for="row in result.appliedRows"
                  :key="row.id"
                  data-test="breakdown-row"
                  :data-row-id="row.id"
                  :data-source="row.source"
                  :data-case-id="row.caseId ?? undefined"
                  :data-origin="row.origin"
                  class="rounded border border-border/60 bg-background p-2 text-[11px]"
                >
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {{ row.source }}
                    </span>
                    <span
                      v-if="row.caseId"
                      class="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
                    >
                      Case {{ row.caseId }}
                    </span>
                    <span class="min-w-0 flex-1 break-words text-foreground">
                      {{ row.label }}
                    </span>
                    <span class="font-semibold tabular-nums text-foreground">
                      {{ rowValue(row) }}
                    </span>
                  </div>
                  <div class="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                    <span>{{ row.origin === 'auto' ? 'Auto' : 'Manual' }}</span>
                    <RuleContent
                      v-if="hasRuleLinks(row)"
                      :content="ruleLinkContent(row)"
                      :module-id="tableModuleId"
                      as="span"
                      data-test="breakdown-rule-link"
                    />
                  </div>
                  <p v-if="row.detail" class="mt-1 text-[10px] leading-snug text-muted-foreground">
                    {{ row.detail }}
                  </p>
                </li>
              </ul>

              <p
                data-test="tank-to-hit-unmodeled-note"
                class="mt-3 border-t border-border/70 pt-2 text-[10px] leading-snug text-muted-foreground"
              >
                Not modelled: Critical Hits, Improbable Hits, Multiple Hits, hit location,
                RoF/malfunction/ammo depletion, Aerial attacks, and LATW own To Hit
                Tables/Bypass.
              </p>
            </div>
          </section>
        </template>
      </div>
    </div>
  </div>
</template>
