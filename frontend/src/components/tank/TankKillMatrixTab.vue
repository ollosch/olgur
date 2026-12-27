<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TankAttackConditionsControls from '@/components/tank/TankAttackConditionsControls.vue'
import {
  buildAttackerProfileFromUnit,
  calculateTankToHit,
} from '@/lib/asl/tankToHit'
import type { TankToHitAppliedRow, TankToHitInput } from '@/lib/asl/tankToHit'
import {
  buildToKillAttackerFromUnit,
  calculateTankKillMatrix,
} from '@/lib/asl/toKill'
import type {
  TankHitAspect,
  TankKillAnyAspectResult,
  TankKillMatrixCell,
  TankKillMatrixResult,
  TankTargetFacing,
  TkOutcomeThresholds,
  TkResultBand,
  TkThresholdBandColor,
  TkThresholdSummary,
} from '@/lib/asl/toKill'
import { parseAslUnits, stripHtml } from '@/lib/asl/units'
import { formatProbability } from '@/lib/twoD6'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/stores/tankTool'
import type { AslAmmo, AslUnit, AslVehicle } from '@/types/asl'
import type { TableDocument } from '@/types/table'

const contentStore = useContentStore()
const store = useTankToolStore()

const AMMO_OPTIONS: ReadonlyArray<{ id: AslAmmo; label: string }> = [
  { id: 'AP', label: 'AP' },
  { id: 'APCR', label: 'APCR' },
  { id: 'APDS', label: 'APDS' },
  { id: 'HEAT', label: 'HEAT' },
]

const FACINGS: readonly TankTargetFacing[] = ['front', 'side', 'rear']

type ProbabilityBand = 'unavailable' | 'none' | 'low' | 'medium' | 'high'

const TILE_BAND_CLASSES: Record<ProbabilityBand, string> = {
  high: 'border-emerald-600/50 bg-emerald-500/10',
  medium: 'border-amber-500/60 bg-amber-500/10',
  low: 'border-sky-600/50 bg-sky-500/10',
  none: 'border-border bg-muted/30',
  unavailable: 'border-dashed border-muted-foreground/50 bg-muted/20 text-muted-foreground',
}

const BAND_CLASSES: Record<TkThresholdBandColor, string> = {
  burning: 'border-orange-600/60 bg-orange-500/20 text-foreground',
  eliminated: 'border-red-600/60 bg-red-500/20 text-foreground',
  immobilize: 'border-amber-500/70 bg-amber-400/25 text-foreground',
  shock: 'border-violet-600/60 bg-violet-500/20 text-foreground',
  dud: 'border-slate-500/60 bg-slate-500/15 text-foreground',
  none: 'border-border bg-muted/40 text-muted-foreground',
}

const BAND_LEGEND: ReadonlyArray<{ color: TkThresholdBandColor; label: string }> = [
  { color: 'burning', label: 'Burning Wreck' },
  { color: 'eliminated', label: 'Eliminated' },
  { color: 'immobilize', label: 'Immobilize (hull)' },
  { color: 'shock', label: 'Shock' },
  { color: 'dud', label: 'Dud (12)' },
  { color: 'none', label: 'No effect' },
]

interface MatrixFacingView {
  facing: TankTargetFacing
  hull: TankKillMatrixCell
  turret: TankKillMatrixCell
  anyAspect: TankKillAnyAspectResult
}

interface AspectCellEntry {
  aspect: TankHitAspect
  cell: TankKillMatrixCell
}

interface MatrixSelection {
  facing: TankTargetFacing
  aspect: TankHitAspect | 'any'
}

const units = computed(() => parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance))
const vehicles = computed(() =>
  units.value.filter((unit): unit is AslVehicle => unit.kind === 'vehicle'),
)

const attackerOptions = computed(() =>
  units.value.filter((unit) => {
    if (!unit.weaponProfile.usable) return false
    return buildAttackerProfileFromUnit(unit).profile.isMortar !== true
  }),
)

const attackerUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === store.killMatrix.attackerId) ?? null,
)
const targetUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === store.killMatrix.targetId) ?? null,
)

const tableDatum = computed(
  () => contentStore.activeTables.find((datum) => datum.slug === 'to-hit') ?? null,
)
const tableDoc = computed<TableDocument | null>(() =>
  tableDatum.value ? (tableDatum.value.content as unknown as TableDocument) : null,
)

const attackerDerived = computed(() =>
  attackerUnit.value
    ? buildAttackerProfileFromUnit(attackerUnit.value, {
        ammo: store.killMatrix.ammo,
        captured: store.killMatrix.conditions.captured,
        nonQualified: store.killMatrix.conditions.nonQualified,
      })
    : null,
)

const attackerProfile = computed(() =>
  attackerDerived.value
    ? {
        ...attackerDerived.value.profile,
        stabilized: store.killMatrix.stabilized,
      }
    : null,
)

const attackerToKill = computed(() =>
  attackerUnit.value
    ? buildToKillAttackerFromUnit(attackerUnit.value, {
        ammo: store.killMatrix.ammo,
      })
    : null,
)

const ammoAvailability = computed(
  () => attackerUnit.value?.weaponProfile.ammoAvailability ?? null,
)

function isSqueezeBoreAmmo(unit: AslUnit, ammo: AslAmmo): boolean {
  if (ammo !== 'APCR') return false
  const profile = unit.weaponProfile
  return (
    profile.barrel === 'extraLong' &&
    (profile.caliberMm === 28 || profile.caliberMm === 40)
  )
}

function unitHasAmmo(unit: AslUnit, ammo: AslAmmo): boolean {
  if (!unit.weaponProfile.usable) return false
  if (isSqueezeBoreAmmo(unit, ammo)) return true
  return unit.weaponProfile.ammoAvailability[ammo] === true
}

function isAmmoAvailable(ammo: AslAmmo): boolean {
  if (!attackerUnit.value) return true
  if (!ammoAvailability.value) return true
  return unitHasAmmo(attackerUnit.value, ammo)
}

function isAmmoDisabled(ammo: AslAmmo): boolean {
  if (!attackerUnit.value || !ammoAvailability.value) return false
  return !isAmmoAvailable(ammo)
}

function ammoUnavailableNote(ammo: AslAmmo): string {
  return `${ammo} is not listed as available for this weapon.`
}

const hasUnavailableAmmo = computed(() => {
  if (!attackerUnit.value || !ammoAvailability.value) return false
  return AMMO_OPTIONS.some((option) => !isAmmoAvailable(option.id))
})

function clearUnsupportedAmmo(unit: AslUnit): void {
  const currentlyListed = AMMO_OPTIONS.some((option) => option.id === store.killMatrix.ammo)
  if (currentlyListed && unitHasAmmo(unit, store.killMatrix.ammo)) return
  const next = AMMO_OPTIONS.find((option) => unitHasAmmo(unit, option.id))?.id ?? 'AP'
  store.killMatrix.ammo = next
}

function onAttackerSelect(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === '') {
    store.killMatrix.attackerId = null
    return
  }
  const unit = units.value.find((candidate) => candidate.id === value)
  if (!unit) return
  store.killMatrix.attackerId = unit.id
  clearUnsupportedAmmo(unit)
}

function onTargetSelect(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  store.killMatrix.targetId = value === '' ? null : value
}

function parseVehicleTargetSize(unit: AslVehicle): number {
  const raw = stripHtml(unit.fields.size ?? '').trim()
  const parsed = Number(raw)
  return raw !== '' && Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : 0
}

const targetSize = computed(() =>
  targetUnit.value && targetUnit.value.kind === 'vehicle'
    ? parseVehicleTargetSize(targetUnit.value)
    : 0,
)

function onRangeInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  store.killMatrix.range =
    raw.trim() === '' || !Number.isFinite(parsed)
      ? 0
      : Math.max(0, Math.trunc(parsed))
}

function stepRange(delta: number): void {
  const current = Number.isFinite(store.killMatrix.range)
    ? Math.trunc(store.killMatrix.range)
    : 0
  store.killMatrix.range = Math.max(0, current + delta)
}

function setAmmo(ammo: AslAmmo): void {
  if (isAmmoDisabled(ammo)) return
  store.killMatrix.ammo = ammo
}

const conditionsOpen = ref(false)

watch(
  () => store.killMatrix.conditions.deliberateImmobilization,
  (value) => {
    if (value) store.killMatrix.conditions.deliberateImmobilization = false
  },
  { immediate: true },
)

const hasSelections = computed(() =>
  Boolean(store.killMatrix.attackerId && store.killMatrix.targetId),
)

const toHitInput = computed<TankToHitInput | null>(() => {
  const profile = attackerProfile.value
  if (!profile) return null
  return {
    profile,
    targetType: 'vehicle',
    targetSize: targetSize.value,
    range: store.killMatrix.range,
    conditions: store.killMatrix.conditions,
    thColorDerivation: attackerDerived.value?.thColorDerivation ?? null,
  }
})

const matrixResult = computed<TankKillMatrixResult | null>(() => {
  if (!hasSelections.value) return null
  return calculateTankKillMatrix({
    table: tableDoc.value,
    toHitInput: toHitInput.value,
    attacker: attackerToKill.value,
    attackerUnit: attackerUnit.value,
    targetUnit: targetUnit.value,
    ammo: store.killMatrix.ammo,
    range: store.killMatrix.range,
    conditions: store.killMatrix.conditions,
    hullDown: store.killMatrix.conditions.hullDown,
  })
})

const controlsToHit = computed(() => {
  if (matrixResult.value?.toHit) return matrixResult.value.toHit
  const table = tableDoc.value
  const input = toHitInput.value
  if (!table || !input) return null
  return calculateTankToHit(table, input)
})

const facingViews = computed<MatrixFacingView[]>(() => {
  const result = matrixResult.value
  if (!result || !result.available) return []
  const views: MatrixFacingView[] = []
  for (const facing of FACINGS) {
    const facingResult = result.facings.find((candidate) => candidate.facing === facing)
    const hull = result.cells.find(
      (candidate) => candidate.facing === facing && candidate.aspect === 'hull',
    )
    const turret = result.cells.find(
      (candidate) => candidate.facing === facing && candidate.aspect === 'turret',
    )
    if (!facingResult || !hull || !turret) continue
    views.push({ facing, hull, turret, anyAspect: facingResult.anyAspect })
  }
  return views
})

const selection = ref<MatrixSelection | null>(null)

function selectCell(facing: TankTargetFacing, aspect: TankHitAspect | 'any'): void {
  selection.value = { facing, aspect }
}

function isSelected(facing: TankTargetFacing, aspect: TankHitAspect | 'any'): boolean {
  return selection.value?.facing === facing && selection.value?.aspect === aspect
}

const selectedCell = computed<TankKillMatrixCell | null>(() => {
  const current = selection.value
  const result = matrixResult.value
  if (!current || !result || !result.available || current.aspect === 'any') return null
  return (
    result.cells.find(
      (cell) => cell.facing === current.facing && cell.aspect === current.aspect,
    ) ?? null
  )
})

const selectedFacing = computed(() => {
  const current = selection.value
  const result = matrixResult.value
  if (!current || !result || !result.available) return null
  return result.facings.find((facing) => facing.facing === current.facing) ?? null
})

const selectedAny = computed<TankKillAnyAspectResult | null>(() =>
  selection.value?.aspect === 'any' ? (selectedFacing.value?.anyAspect ?? null) : null,
)

const selectedToHit = computed(() => selectedCell.value?.breakdown.toHit ?? null)
const selectedAnyToHit = computed(
  () =>
    selectedFacing.value?.hull.breakdown.toHit ??
    selectedFacing.value?.turret.breakdown.toHit ??
    null,
)

const selectedWarnings = computed<string[]>(() => {
  if (selectedCell.value) return selectedCell.value.warnings
  if (selectedAny.value) return selectedAny.value.warnings
  return []
})

interface ThresholdRowView {
  key: string
  label: string
  color: TkThresholdBandColor
  summary: TkThresholdSummary
}

const thresholdRows = computed<ThresholdRowView[]>(() => {
  const thresholds: TkOutcomeThresholds | null = selectedCell.value?.thresholds ?? null
  if (!thresholds) return []
  const entries: Array<[string, TkThresholdSummary]> = [
    ['dud', thresholds.dud],
    ['eliminated', thresholds.eliminated],
    ['burning-wreck', thresholds.burningWreck],
    ['eliminated-not-burning', thresholds.eliminatedNotBurning],
    ['immobilize', thresholds.immobilize],
    ['automatic-shock', thresholds.automaticShock],
    ['possible-shock', thresholds.possibleShock],
    ['no-effect', thresholds.noEffect],
  ]
  return entries.map(([key, summary]) => ({
    key,
    label: summary.label,
    color: summary.color,
    summary,
  }))
})

function aspectCells(view: MatrixFacingView): AspectCellEntry[] {
  return [
    { aspect: 'hull', cell: view.hull },
    { aspect: 'turret', cell: view.turret },
  ]
}

function probabilityBand(probability: number | null): ProbabilityBand {
  if (probability === null) return 'unavailable'
  if (probability <= 0) return 'none'
  if (probability < 0.3) return 'low'
  if (probability < 0.6) return 'medium'
  return 'high'
}

function facingLabel(facing: TankTargetFacing): string {
  return facing.charAt(0).toUpperCase() + facing.slice(1)
}

function attackerName(): string {
  return attackerUnit.value?.name ?? store.killMatrix.attackerId ?? 'Attacker'
}

function targetName(): string {
  return targetUnit.value?.name ?? store.killMatrix.targetId ?? 'Target'
}

function tileAriaLabel(
  facing: TankTargetFacing,
  aspect: TankHitAspect,
  cell: TankKillMatrixCell,
): string {
  const base = `${facingLabel(facing)} ${aspect}: ${attackerName()} vs ${targetName()}`
  if (!cell.available) {
    return `${base}, unavailable: ${cell.unavailableReason ?? 'no result'}`
  }
  const perShot =
    cell.perShotKillProbability !== null
      ? formatProbability(cell.perShotKillProbability)
      : 'unavailable'
  const conditional =
    cell.conditionalKillProbability !== null
      ? formatProbability(cell.conditionalKillProbability)
      : 'unavailable'
  const finalTk =
    cell.finalTk !== null ? `Final TK# ${cell.finalTk}` : 'no Final TK#'
  return `${base}, ${perShot} per shot, ${conditional} given hit, ${finalTk}`
}

function anyAriaLabel(facing: TankTargetFacing, any: TankKillAnyAspectResult): string {
  const base = `${facingLabel(facing)} any aspect: ${attackerName()} vs ${targetName()}`
  if (!any.available) {
    return `${base}, unavailable: ${any.unavailableReason ?? 'no result'}`
  }
  const perShot =
    any.perShotKillProbability !== null
      ? formatProbability(any.perShotKillProbability)
      : 'unavailable'
  const conditional =
    any.conditionalKillProbability !== null
      ? formatProbability(any.conditionalKillProbability)
      : 'unavailable'
  return `${base}, ${perShot} per shot, ${conditional} given hit`
}

function zonePlacementClass(facing: TankTargetFacing): string {
  if (facing === 'front') {
    return '@min-[720px]/tank-kill-matrix:col-start-2 @min-[720px]/tank-kill-matrix:row-start-1'
  }
  if (facing === 'side') {
    return '@min-[720px]/tank-kill-matrix:col-start-3 @min-[720px]/tank-kill-matrix:row-start-2'
  }
  return '@min-[720px]/tank-kill-matrix:col-start-2 @min-[720px]/tank-kill-matrix:row-start-3'
}

function formatDrValues(values: readonly number[]): string {
  const sorted = [...new Set(values)].sort((a, b) => a - b)
  if (sorted.length === 0) return '—'
  const parts: string[] = []
  let start = sorted[0] ?? 0
  let previous = start
  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index] ?? previous
    if (current === previous + 1) {
      previous = current
      continue
    }
    parts.push(start === previous ? String(start) : `${start}–${previous}`)
    start = current
    previous = current
  }
  parts.push(start === previous ? String(start) : `${start}–${previous}`)
  return parts.join(', ')
}

function bandShortLabel(band: TkResultBand): string {
  const shortLabels: Record<TkResultBand['id'], string> = {
    'burning-wreck': 'Burning',
    eliminated: 'Elim',
    immobilize: 'Immob',
    'automatic-shock': 'Shock',
    'possible-shock': 'Poss shock',
    dud: 'Dud',
    'no-effect': 'No effect',
  }
  return `${shortLabels[band.id]} ${formatDrValues(band.drValues)}`
}

function thresholdRangeText(summary: TkThresholdSummary): string {
  if (summary.drValues.length === 0) return 'No DR values'
  return `DR ${formatDrValues(summary.drValues)}`
}

function formatProbabilityOrDash(probability: number | null): string {
  return probability === null ? '—' : formatProbability(probability)
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}

function toHitRowValue(row: TankToHitAppliedRow): string {
  return row.source === 'C3' ? String(row.adjustment) : signed(row.adjustment)
}
</script>

<template>
  <div
    data-test="tank-kill-matrix"
    class="@container/tank-kill-matrix flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <h2 class="sr-only">Kill Matrix</h2>

    <div
      data-test="kill-matrix-selectors"
      class="flex shrink-0 flex-col gap-2 border-b border-border bg-background p-2 @min-[640px]/tank-kill-matrix:px-3"
    >
      <div class="grid grid-cols-1 gap-2 @min-[640px]/tank-kill-matrix:grid-cols-2">
        <label class="flex min-w-0 flex-col gap-1">
          <span class="text-[10px] font-medium text-muted-foreground">Attacker</span>
          <select
            data-test="kill-matrix-attacker-select"
            aria-label="Attacker"
            :value="store.killMatrix.attackerId ?? ''"
            class="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            @change="onAttackerSelect"
          >
            <option value="">Choose attacker…</option>
            <option v-for="unit in attackerOptions" :key="unit.id" :value="unit.id">
              {{ unit.name }} ({{ unit.kind === 'vehicle' ? 'Vehicle' : 'Ordnance' }})
            </option>
          </select>
        </label>

        <label class="flex min-w-0 flex-col gap-1">
          <span class="text-[10px] font-medium text-muted-foreground">Target vehicle</span>
          <select
            data-test="kill-matrix-target-select"
            aria-label="Target vehicle"
            :value="store.killMatrix.targetId ?? ''"
            class="h-8 min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            @change="onTargetSelect"
          >
            <option value="">Choose target vehicle…</option>
            <option v-for="unit in vehicles" :key="unit.id" :value="unit.id">
              {{ unit.name }}
            </option>
          </select>
        </label>
      </div>

      <p
        v-if="attackerOptions.length === 0"
        data-test="kill-matrix-no-attackers"
        class="text-[10px] leading-snug text-muted-foreground"
      >
        No vehicle or direct-fire ordnance with a usable gun is available.
      </p>

      <div class="flex flex-wrap items-end gap-2">
        <div class="flex min-w-0 flex-col gap-1">
          <span class="text-[10px] font-medium text-muted-foreground">Range (hexes)</span>
          <div class="flex items-center gap-1">
            <button
              type="button"
              data-test="kill-matrix-range-decrement"
              aria-label="Decrease range"
              :disabled="store.killMatrix.range <= 0"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepRange(-1)"
            >
              −
            </button>
            <input
              type="number"
              min="0"
              step="1"
              data-test="kill-matrix-range"
              aria-label="Range in hexes"
              :value="store.killMatrix.range"
              class="h-8 w-16 min-w-0 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              @input="onRangeInput"
            />
            <button
              type="button"
              data-test="kill-matrix-range-increment"
              aria-label="Increase range"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
              @click="stepRange(1)"
            >
              +
            </button>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-1">
          <span class="text-[10px] font-medium text-muted-foreground">Ammo</span>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Ammo">
            <button
              v-for="option in AMMO_OPTIONS"
              :key="option.id"
              type="button"
              :data-test="`kill-matrix-ammo-${option.id}`"
              :aria-pressed="store.killMatrix.ammo === option.id ? 'true' : 'false'"
              :disabled="isAmmoDisabled(option.id)"
              :title="isAmmoDisabled(option.id) ? ammoUnavailableNote(option.id) : undefined"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                store.killMatrix.ammo === option.id
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setAmmo(option.id)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <button
          type="button"
          data-test="kill-matrix-conditions-toggle"
          :aria-expanded="conditionsOpen ? 'true' : 'false'"
          aria-controls="kill-matrix-conditions-panel"
          class="inline-flex min-h-8 items-center justify-center gap-1 rounded border border-border bg-secondary px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
          @click="conditionsOpen = !conditionsOpen"
        >
          <span>Attack conditions</span>
          <span class="text-muted-foreground">{{ conditionsOpen ? 'Hide' : 'Show' }}</span>
        </button>
      </div>

      <p
        v-if="hasUnavailableAmmo"
        data-test="kill-matrix-ammo-note"
        class="text-[10px] leading-snug text-muted-foreground"
      >
        Some ammunition is not listed for this weapon; unavailable options are disabled.
      </p>
    </div>

    <div data-test="kill-matrix-body" class="min-h-0 flex-1 overflow-y-auto p-3">
      <section
        v-if="conditionsOpen"
        id="kill-matrix-conditions-panel"
        data-test="kill-matrix-conditions-panel"
        class="mb-3 rounded-md border border-border/70 bg-muted/10 p-2"
      >
        <TankAttackConditionsControls
          :conditions="store.killMatrix.conditions"
          target-type="vehicle"
          :weapon-kind="attackerProfile?.weaponKind ?? 'gun'"
          :caliber-mm="attackerProfile?.caliberMm ?? 0"
          :is-mortar="false"
          :requires-buttoned-up="attackerDerived?.profile.requiresButtonedUp ?? false"
          :disabled-cases="controlsToHit?.disabledCases ?? []"
          case-g-disabled-reason="Deliberate Immobilization is resolved on the To Hit tab."
          :stabilized="store.killMatrix.stabilized"
          show-stabilized
          @update:stabilized="store.killMatrix.stabilized = $event"
        />
      </section>

      <section
        v-if="!tableDoc"
        data-test="kill-matrix-table-unavailable"
        class="rounded-md border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground"
      >
        <h3 class="mb-1 text-sm font-semibold text-foreground">To Hit table unavailable</h3>
        <p>
          The active To Hit table is unavailable, so per-shot kill probabilities cannot be
          calculated. Load a System with the To Hit table content and try again.
        </p>
      </section>

      <section
        v-else-if="!hasSelections"
        data-test="kill-matrix-empty"
        class="rounded-md border border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground"
      >
        <h3 class="mb-1 text-sm font-semibold text-foreground">Choose an attacker and target</h3>
        <p v-if="!store.killMatrix.attackerId">
          Select an attacker vehicle or direct-fire ordnance with a usable gun.
        </p>
        <p v-if="!store.killMatrix.targetId">Select a target vehicle.</p>
        <p v-if="attackerOptions.length === 0" class="mt-1">
          No useable gun attack is available in the active content.
        </p>
      </section>

      <section
        v-else-if="!matrixResult || !matrixResult.available"
        data-test="kill-matrix-unavailable"
        class="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
      >
        <h3 class="mb-1 text-sm font-semibold">Kill matrix unavailable</h3>
        <p data-test="kill-matrix-reason">
          {{ matrixResult?.reason ?? 'The current selections cannot produce a kill matrix.' }}
        </p>
        <ul
          v-if="matrixResult && matrixResult.issues.length > 0"
          data-test="kill-matrix-issues"
          class="mt-2 list-disc space-y-1 pl-4 text-[11px]"
        >
          <li v-for="issue in matrixResult.issues" :key="`${issue.code}:${issue.message}`">
            {{ issue.message }}
          </li>
        </ul>
        <ul
          v-if="matrixResult && matrixResult.warnings.length > 0"
          data-test="kill-matrix-unavailable-warnings"
          class="mt-2 list-disc space-y-1 pl-4 text-[11px] text-muted-foreground"
        >
          <li v-for="warning in matrixResult.warnings" :key="warning">{{ warning }}</li>
        </ul>
      </section>

      <div
        v-else
        data-test="kill-matrix-result"
        class="flex min-h-0 flex-col gap-3"
      >
        <div
          data-test="kill-matrix-layout"
          class="flex flex-col gap-3 @min-[760px]/tank-kill-matrix:flex-row @min-[760px]/tank-kill-matrix:items-start"
        >
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-background px-3 py-2 text-xs"
            >
              <p class="font-semibold text-foreground">
                {{ attackerName() }} vs {{ targetName() }}
              </p>
              <p class="text-muted-foreground">
                {{ store.killMatrix.range }} hexes · {{ store.killMatrix.ammo }} · Hit
                {{ formatProbability(matrixResult.hitProbability ?? 0) }}
              </p>
            </div>

            <ul
              v-if="matrixResult.warnings.length > 0"
              data-test="kill-matrix-warnings"
              class="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-foreground"
            >
              <li
                v-for="warning in matrixResult.warnings"
                :key="warning"
                data-test="kill-matrix-warning"
              >
                {{ warning }}
              </li>
            </ul>

            <section
              data-test="tank-kill-diagram"
              aria-label="Tank kill diagram"
              class="grid grid-cols-1 gap-2 @min-[720px]/tank-kill-matrix:grid-cols-[minmax(0,1fr)_minmax(7rem,11rem)_minmax(0,1fr)] @min-[720px]/tank-kill-matrix:grid-rows-[auto_auto_auto] @min-[720px]/tank-kill-matrix:items-center"
            >
              <div
                data-test="tank-kill-silhouette"
                class="flex flex-col items-center justify-center rounded-md border border-border/60 bg-muted/20 p-2 @min-[720px]/tank-kill-matrix:col-start-2 @min-[720px]/tank-kill-matrix:row-start-2"
              >
                <svg
                  viewBox="0 0 120 160"
                  role="img"
                  aria-label="Top-down tank silhouette: Front at top, sides to the left and right, rear at bottom"
                  class="h-24 w-auto @min-[720px]/tank-kill-matrix:h-36"
                >
                  <title>Tank silhouette</title>
                  <rect
                    x="16"
                    y="18"
                    width="20"
                    height="124"
                    rx="5"
                    class="fill-muted stroke-muted-foreground/60"
                    stroke-width="2"
                  />
                  <rect
                    x="84"
                    y="18"
                    width="20"
                    height="124"
                    rx="5"
                    class="fill-muted stroke-muted-foreground/60"
                    stroke-width="2"
                  />
                  <path
                    d="M38 28 L82 28 L86 40 L86 126 L78 142 L42 142 L34 126 L34 40 Z"
                    class="fill-secondary stroke-foreground/70"
                    stroke-width="2"
                  />
                  <rect
                    x="45"
                    y="50"
                    width="30"
                    height="48"
                    rx="7"
                    class="fill-background stroke-foreground/70"
                    stroke-width="2"
                  />
                  <circle
                    cx="60"
                    cy="74"
                    r="11"
                    class="fill-foreground/10 stroke-foreground/70"
                    stroke-width="2"
                  />
                  <rect
                    x="56"
                    y="8"
                    width="8"
                    height="48"
                    rx="2"
                    class="fill-foreground/40 stroke-foreground/70"
                    stroke-width="1.5"
                  />
                  <text
                    x="60"
                    y="14"
                    text-anchor="middle"
                    class="fill-muted-foreground text-[10px] font-semibold"
                  >
                    FRONT
                  </text>
                  <text
                    x="60"
                    y="156"
                    text-anchor="middle"
                    class="fill-muted-foreground text-[10px] font-semibold"
                  >
                    REAR
                  </text>
                </svg>
              </div>

              <section
                v-for="view in facingViews"
                :key="view.facing"
                :data-test="`kill-matrix-zone-${view.facing}`"
                :data-facing="view.facing"
                :aria-label="`${facingLabel(view.facing)} facing`"
                role="group"
                :class="[
                  'flex min-w-0 flex-col gap-1.5 rounded-md border border-border/70 bg-background p-2',
                  zonePlacementClass(view.facing),
                ]"
              >
                <h3 class="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {{ facingLabel(view.facing) }}
                </h3>

                <div class="grid grid-cols-2 gap-1.5">
                  <template
                    v-for="entry in aspectCells(view)"
                    :key="`${view.facing}-${entry.aspect}`"
                  >
                    <button
                      type="button"
                      :data-test="`kill-matrix-tile-${view.facing}-${entry.aspect}`"
                      :data-facing="view.facing"
                      :data-aspect="entry.aspect"
                      :data-available="entry.cell.available ? 'true' : 'false'"
                      :data-probability-band="
                        probabilityBand(entry.cell.perShotKillProbability)
                      "
                      :aria-pressed="
                        isSelected(view.facing, entry.aspect) ? 'true' : 'false'
                      "
                      :aria-label="tileAriaLabel(view.facing, entry.aspect, entry.cell)"
                      :class="[
                        'flex min-h-8 min-w-0 flex-col items-start gap-0.5 rounded border p-1.5 text-left text-foreground transition-colors',
                        TILE_BAND_CLASSES[
                          probabilityBand(entry.cell.perShotKillProbability)
                        ],
                        isSelected(view.facing, entry.aspect)
                          ? 'ring-2 ring-primary'
                          : 'hover:border-primary/60',
                      ]"
                      @click="selectCell(view.facing, entry.aspect)"
                    >
                      <span class="flex w-full items-center justify-between gap-1">
                        <span
                          class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                        >
                          {{ entry.aspect }}
                        </span>
                        <span
                          v-if="entry.cell.available && entry.cell.finalTk !== null"
                          data-test="kill-matrix-tile-final-tk"
                          class="rounded bg-background/70 px-1 text-[10px] font-semibold tabular-nums text-foreground"
                        >
                          TK# {{ entry.cell.finalTk }}
                        </span>
                      </span>

                      <template
                        v-if="
                          entry.cell.available &&
                          entry.cell.perShotKillProbability !== null
                        "
                      >
                        <span
                          data-test="kill-matrix-tile-per-shot"
                          class="text-base leading-tight font-bold tabular-nums text-foreground"
                        >
                          {{ formatProbability(entry.cell.perShotKillProbability) }}
                        </span>
                        <span class="text-[9px] uppercase tracking-wide text-muted-foreground">
                          per shot
                        </span>
                        <span
                          data-test="kill-matrix-tile-conditional"
                          class="text-[10px] leading-tight text-muted-foreground"
                        >
                          Given hit
                          {{ formatProbabilityOrDash(entry.cell.conditionalKillProbability) }}
                        </span>
                        <span
                          v-if="entry.cell.thresholds"
                          class="mt-0.5 flex flex-wrap gap-0.5"
                        >
                          <span
                            v-for="band in entry.cell.thresholds.bands"
                            :key="band.id"
                            data-test="kill-matrix-tile-band"
                            :data-band-color="band.color"
                            :title="`${band.label}: ${formatDrValues(band.drValues)} (${formatProbability(band.probability)})`"
                            :class="[
                              'rounded border px-1 py-0.5 text-[9px] leading-none',
                              BAND_CLASSES[band.color],
                              `kill-band-pattern-${band.color}`,
                            ]"
                          >
                            {{ bandShortLabel(band) }}
                          </span>
                        </span>
                      </template>
                      <template v-else>
                        <span class="text-xs font-semibold text-foreground">Unavailable</span>
                        <span class="text-[10px] leading-snug text-muted-foreground">
                          {{ entry.cell.unavailableReason ?? 'No result' }}
                        </span>
                      </template>
                    </button>
                  </template>
                </div>

                <button
                  type="button"
                  :data-test="`kill-matrix-any-${view.facing}`"
                  :data-facing="view.facing"
                  data-aspect="any"
                  :data-available="view.anyAspect.available ? 'true' : 'false'"
                  :data-probability-band="
                    probabilityBand(
                      view.anyAspect.available
                        ? view.anyAspect.perShotKillProbability
                        : null,
                    )
                  "
                  :aria-pressed="isSelected(view.facing, 'any') ? 'true' : 'false'"
                  :aria-label="anyAriaLabel(view.facing, view.anyAspect)"
                  :class="[
                    'flex min-h-8 min-w-0 flex-col items-start rounded border px-2 py-1 text-left text-foreground transition-colors',
                    TILE_BAND_CLASSES[
                      probabilityBand(
                        view.anyAspect.available
                          ? view.anyAspect.perShotKillProbability
                          : null,
                      )
                    ],
                    isSelected(view.facing, 'any')
                      ? 'ring-2 ring-primary'
                      : 'hover:border-primary/60',
                  ]"
                  @click="selectCell(view.facing, 'any')"
                >
                  <span
                    class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    Any aspect
                  </span>
                  <template
                    v-if="
                      view.anyAspect.available &&
                      view.anyAspect.perShotKillProbability !== null
                    "
                  >
                    <span
                      data-test="kill-matrix-any-per-shot"
                      class="text-sm font-bold tabular-nums text-foreground"
                    >
                      {{ formatProbability(view.anyAspect.perShotKillProbability) }}
                    </span>
                    <span class="text-[9px] uppercase tracking-wide text-muted-foreground">
                      per shot
                    </span>
                    <span
                      v-if="view.anyAspect.conditionalKillProbability !== null"
                      data-test="kill-matrix-any-conditional"
                      class="text-[10px] leading-tight text-muted-foreground"
                    >
                      Given hit
                      {{ formatProbability(view.anyAspect.conditionalKillProbability) }}
                    </span>
                  </template>
                  <template v-else>
                    <span class="text-[10px] font-semibold text-foreground">Unavailable</span>
                    <span
                      v-if="view.anyAspect.unavailableReason"
                      class="text-[9px] leading-snug text-muted-foreground"
                    >
                      {{ view.anyAspect.unavailableReason }}
                    </span>
                  </template>
                </button>
              </section>
            </section>

            <section class="rounded-md border border-border/70 bg-background p-2">
              <h3 class="mb-1.5 text-xs font-semibold text-foreground">
                Compact matrix table
              </h3>
              <table
                data-test="kill-matrix-table"
                class="w-full border-collapse text-left text-[11px]"
              >
                <caption class="sr-only">
                  Kill probabilities by target facing and hit aspect
                </caption>
                <thead>
                  <tr>
                    <th scope="col" class="border-b border-border p-1">Facing</th>
                    <th scope="col" class="border-b border-border p-1">Hull</th>
                    <th scope="col" class="border-b border-border p-1">Turret</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="view in facingViews"
                    :key="view.facing"
                    :data-test="`kill-matrix-row-${view.facing}`"
                  >
                    <th
                      scope="row"
                      class="border-b border-border/60 p-1 align-top font-semibold text-foreground"
                    >
                      {{ facingLabel(view.facing) }}
                    </th>
                    <td
                      v-for="entry in aspectCells(view)"
                      :key="`${view.facing}-${entry.aspect}`"
                      class="border-b border-border/60 p-1 align-top"
                    >
                      <button
                        type="button"
                        :data-test="`kill-matrix-cell-${view.facing}-${entry.aspect}`"
                        :data-facing="view.facing"
                        :data-aspect="entry.aspect"
                        :data-available="entry.cell.available ? 'true' : 'false'"
                        :data-probability-band="
                          probabilityBand(entry.cell.perShotKillProbability)
                        "
                        :aria-pressed="
                          isSelected(view.facing, entry.aspect) ? 'true' : 'false'
                        "
                        :aria-label="tileAriaLabel(view.facing, entry.aspect, entry.cell)"
                        :class="[
                          'flex min-h-8 w-full min-w-0 flex-col rounded border p-1 text-left text-[10px] text-foreground transition-colors',
                          TILE_BAND_CLASSES[
                            probabilityBand(entry.cell.perShotKillProbability)
                          ],
                          isSelected(view.facing, entry.aspect)
                            ? 'ring-2 ring-primary'
                            : 'hover:border-primary/60',
                        ]"
                        @click="selectCell(view.facing, entry.aspect)"
                      >
                        <template
                          v-if="
                            entry.cell.available &&
                            entry.cell.perShotKillProbability !== null
                          "
                        >
                          <span class="font-semibold tabular-nums text-foreground">
                            {{ formatProbability(entry.cell.perShotKillProbability) }} per
                            shot
                          </span>
                          <span class="tabular-nums text-muted-foreground">
                            Given hit
                            {{
                              formatProbabilityOrDash(entry.cell.conditionalKillProbability)
                            }}
                          </span>
                          <span class="font-semibold tabular-nums text-foreground">
                            TK# {{ entry.cell.finalTk ?? '—' }}
                          </span>
                        </template>
                        <template v-else>
                          <span class="font-semibold text-foreground">Unavailable</span>
                          <span class="text-muted-foreground">
                            {{ entry.cell.unavailableReason ?? 'No result' }}
                          </span>
                        </template>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section
              data-test="kill-matrix-legend"
              class="rounded-md border border-border/70 bg-background p-2 text-[10px] leading-snug text-muted-foreground"
            >
              <h3 class="mb-1 text-xs font-semibold text-foreground">Legend &amp; assumptions</h3>
              <ul class="list-disc space-y-0.5 pl-4">
                <li>
                  Per-shot is the headline kill chance and includes To Hit probability;
                  Given hit (conditional) is the kill chance assuming the shot hits.
                </li>
                <li>
                  Eliminated headline excludes Dud (original DR 12) and includes Burning
                  Wreck; Critical Hit (Case C) is not applied by default.
                </li>
                <li>Direct fire only; special notes/dagger exceptions are not applied.</li>
                <li>
                  TH conditions: Attack conditions apply (default CE/stationary with no TEM
                  or hindrance).
                </li>
                <li>
                  Hull Down (HD): only turret hits count; hull cells are unavailable and
                  Any aspect uses turret hits only.
                </li>
              </ul>
              <div
                data-test="kill-matrix-probability-legend"
                class="mt-2 flex flex-wrap gap-1.5"
              >
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.high,
                  ]"
                >
                  High ≥60%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.medium,
                  ]"
                >
                  Medium 30–59%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.low,
                  ]"
                >
                  Low &lt;30%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    TILE_BAND_CLASSES.none,
                  ]"
                >
                  0%
                </span>
                <span
                  :class="[
                    'rounded border px-1 py-0.5',
                    TILE_BAND_CLASSES.unavailable,
                  ]"
                >
                  Unavailable (dashed)
                </span>
              </div>
              <div
                data-test="kill-matrix-band-legend"
                class="mt-1.5 flex flex-wrap gap-1.5"
              >
                <span
                  v-for="item in BAND_LEGEND"
                  :key="item.color"
                  :data-band-color="item.color"
                  :class="[
                    'rounded border px-1 py-0.5 text-foreground',
                    BAND_CLASSES[item.color],
                    `kill-band-pattern-${item.color}`,
                  ]"
                >
                  {{ item.label }}
                </span>
              </div>
            </section>
          </div>

          <aside
            data-test="kill-matrix-details"
            aria-label="Kill matrix details"
            class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3 text-[11px] @min-[760px]/tank-kill-matrix:w-80 @min-[760px]/tank-kill-matrix:shrink-0"
          >
            <template v-if="selectedCell">
              <div>
                <h3 class="text-xs font-semibold text-foreground">
                  {{ facingLabel(selectedCell.facing) }} {{ selectedCell.aspect }}
                </h3>
                <p class="text-[10px] text-muted-foreground">
                  {{ attackerName() }} vs {{ targetName() }}
                </p>
              </div>

              <div
                v-if="!selectedCell.available"
                data-test="details-unavailable"
                class="rounded border border-destructive/40 bg-destructive/10 p-2 text-[11px] text-foreground"
              >
                <p class="font-semibold">Unavailable</p>
                <p>{{ selectedCell.unavailableReason ?? 'This cell cannot be calculated.' }}</p>
              </div>

              <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Per shot</dt>
                  <dd
                    data-test="details-per-shot"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbabilityOrDash(selectedCell.perShotKillProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Given hit</dt>
                  <dd
                    data-test="details-conditional"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbabilityOrDash(selectedCell.conditionalKillProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Hit probability</dt>
                  <dd
                    data-test="details-hit-probability"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ formatProbability(selectedCell.hitProbability) }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-1">
                  <dt class="text-muted-foreground">Final TK#</dt>
                  <dd
                    data-test="details-final-tk"
                    class="font-semibold tabular-nums text-foreground"
                  >
                    {{ selectedCell.finalTk ?? '—' }}
                  </dd>
                </div>
              </dl>

              <section data-test="details-to-hit" class="border-t border-border/60 pt-2">
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  To Hit
                </h4>
                <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Basic TH#</dt>
                    <dd
                      data-test="details-basic-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.basicTh ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">C4 adjustment</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ signed(selectedToHit?.c4Total ?? 0) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Modified TH#</dt>
                    <dd
                      data-test="details-modified-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.modifiedTh ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">DRM total</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ signed(selectedToHit?.drmTotal ?? 0) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Final TH#</dt>
                    <dd
                      data-test="details-final-th"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedToHit?.finalTh ?? '—' }}
                    </dd>
                  </div>
                </dl>
                <ul v-if="selectedToHit" class="mt-1.5 space-y-1">
                  <li
                    v-for="row in selectedToHit.appliedRows"
                    :key="row.id"
                    data-test="details-th-row"
                    :data-source="row.source"
                    :data-row-id="row.id"
                    class="rounded border border-border/60 p-1 text-[10px]"
                  >
                    <span class="mr-1 rounded bg-muted px-1 font-semibold text-muted-foreground">
                      {{ row.source }}
                    </span>
                    <span class="text-foreground">{{ row.label }}</span>
                    <span class="float-right font-semibold tabular-nums text-foreground">
                      {{ toHitRowValue(row) }}
                    </span>
                  </li>
                </ul>
              </section>

              <section data-test="details-tk" class="border-t border-border/60 pt-2">
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  To Kill
                </h4>
                <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Basic TK#</dt>
                    <dd
                      data-test="details-basic-tk"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedCell.basicTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Modified TK#</dt>
                    <dd
                      data-test="details-modified-tk"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedCell.modifiedTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Final TK#</dt>
                    <dd class="font-semibold tabular-nums text-foreground">
                      {{ selectedCell.finalTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case A</dt>
                    <dd
                      data-test="details-case-a"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ signed(selectedCell.caseA) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case D</dt>
                    <dd
                      data-test="details-case-d"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ signed(selectedCell.caseD) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">AF used</dt>
                    <dd
                      data-test="details-af"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{
                        selectedCell.afUsed !== null
                          ? selectedCell.afUsed
                          : selectedCell.unarmored
                            ? 'None (unarmored)'
                            : '—'
                      }}
                    </dd>
                  </div>
                </dl>
              </section>

              <section
                data-test="details-thresholds"
                class="border-t border-border/60 pt-2"
              >
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Result thresholds
                </h4>
                <ul v-if="thresholdRows.length > 0" class="space-y-1">
                  <li
                    v-for="row in thresholdRows"
                    :key="row.key"
                    data-test="details-threshold"
                    :data-threshold="row.key"
                    :data-band-color="row.color"
                    :class="[
                      'rounded border p-1',
                      BAND_CLASSES[row.color],
                      `kill-band-pattern-${row.color}`,
                    ]"
                  >
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="font-semibold text-foreground">{{ row.label }}</span>
                      <span class="tabular-nums text-foreground">
                        {{
                          row.summary.applies
                            ? formatProbability(row.summary.probability)
                            : '—'
                        }}
                      </span>
                    </div>
                    <div class="flex flex-wrap justify-between gap-2 text-[10px]">
                      <span>
                        {{
                          row.summary.applies
                            ? thresholdRangeText(row.summary)
                            : 'Not applicable for this aspect'
                        }}
                      </span>
                      <span v-if="row.summary.includedInEliminated">
                        Included in Eliminated
                      </span>
                    </div>
                  </li>
                </ul>
              </section>

              <section
                v-if="selectedWarnings.length > 0"
                data-test="details-warnings"
                class="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] leading-snug text-foreground"
              >
                <ul class="space-y-1">
                  <li
                    v-for="warning in selectedWarnings"
                    :key="warning"
                    data-test="details-warning"
                  >
                    {{ warning }}
                  </li>
                </ul>
              </section>
            </template>

            <div v-else-if="selectedAny" data-test="details-any">
              <template v-if="selection">
                <h3 class="text-xs font-semibold text-foreground">
                  {{ facingLabel(selection.facing) }} — Any aspect
                </h3>
                <p class="text-[10px] text-muted-foreground">
                  {{ attackerName() }} vs {{ targetName() }}
                </p>
                <p class="mt-1 text-[10px] leading-snug text-muted-foreground">
                  Weighted by Original TH coloured/white dice hit location
                  <template v-if="matrixResult?.hullDown">
                    ; Hull Down uses turret hits only
                  </template>
                  .
                </p>

                <dl class="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Per shot</dt>
                    <dd
                      data-test="details-any-per-shot"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbabilityOrDash(selectedAny.perShotKillProbability) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Given hit</dt>
                    <dd
                      data-test="details-any-conditional"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbabilityOrDash(selectedAny.conditionalKillProbability) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Hit probability</dt>
                    <dd
                      data-test="details-any-hit-probability"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatProbability(selectedAny.hitProbability) }}
                    </dd>
                  </div>
                </dl>

                <p
                  data-test="details-any-pairs"
                  class="mt-1 text-[10px] text-muted-foreground"
                >
                  Hit pairs: total {{ selectedAny.hitPairCounts.total }} (hull
                  {{ selectedAny.hitPairCounts.hull }}, turret
                  {{ selectedAny.hitPairCounts.turret }}).
                </p>

                <p
                  v-if="!selectedAny.available && selectedAny.unavailableReason"
                  data-test="details-any-unavailable"
                  class="mt-2 rounded border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-foreground"
                >
                  Unavailable: {{ selectedAny.unavailableReason }}
                </p>

                <section
                  v-if="selectedAnyToHit"
                  class="mt-2 border-t border-border/60 pt-2"
                >
                  <h4
                    class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    To Hit
                  </h4>
                  <dl class="grid grid-cols-2 gap-x-2 gap-y-1">
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Basic TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.basicTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Modified TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.modifiedTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">Final TH#</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ selectedAnyToHit.finalTh ?? '—' }}
                      </dd>
                    </div>
                    <div class="flex items-baseline justify-between gap-1">
                      <dt class="text-muted-foreground">DRM total</dt>
                      <dd class="font-semibold tabular-nums text-foreground">
                        {{ signed(selectedAnyToHit.drmTotal ?? 0) }}
                      </dd>
                    </div>
                  </dl>
                  <ul class="mt-1.5 space-y-1">
                    <li
                      v-for="row in selectedAnyToHit.appliedRows"
                      :key="row.id"
                      data-test="details-th-row"
                      :data-source="row.source"
                      :data-row-id="row.id"
                      class="rounded border border-border/60 p-1 text-[10px]"
                    >
                      <span
                        class="mr-1 rounded bg-muted px-1 font-semibold text-muted-foreground"
                      >
                        {{ row.source }}
                      </span>
                      <span class="text-foreground">{{ row.label }}</span>
                      <span class="float-right font-semibold tabular-nums text-foreground">
                        {{ toHitRowValue(row) }}
                      </span>
                    </li>
                  </ul>
                </section>

                <section
                  v-if="selectedWarnings.length > 0"
                  data-test="details-warnings"
                  class="mt-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] leading-snug text-foreground"
                >
                  <ul class="space-y-1">
                    <li
                      v-for="warning in selectedWarnings"
                      :key="warning"
                      data-test="details-warning"
                    >
                      {{ warning }}
                    </li>
                  </ul>
                </section>
              </template>
            </div>

            <div
              v-else
              data-test="kill-matrix-details-empty"
              class="text-xs text-muted-foreground"
            >
              Select a tile or table cell to see To Hit, To Kill, and threshold details.
            </div>
          </aside>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kill-band-pattern-burning {
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    rgba(234, 88, 12, 0.35) 3px 5px
  );
}

.kill-band-pattern-eliminated {
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 3px,
    rgba(220, 38, 38, 0.35) 3px 5px
  );
}

.kill-band-pattern-immobilize {
  background-image: radial-gradient(rgba(217, 119, 6, 0.45) 1px, transparent 1.5px);
  background-size: 5px 5px;
}

.kill-band-pattern-shock {
  background-image: repeating-linear-gradient(
    0deg,
    transparent 0 3px,
    rgba(124, 58, 237, 0.35) 3px 5px
  );
}

.kill-band-pattern-dud {
  background-image: repeating-linear-gradient(
    90deg,
    transparent 0 4px,
    rgba(100, 116, 139, 0.4) 4px 5px
  );
}

.kill-band-pattern-none {
  background-image: none;
}
</style>
