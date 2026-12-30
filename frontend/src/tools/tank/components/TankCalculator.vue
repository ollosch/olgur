<script setup lang="ts">
import { computed, ref } from 'vue'
import TankUnitPicker from '@/tools/tank/components/TankUnitPicker.vue'
import {
  buildToKillAttackerFromUnit,
  calculateTankKillMatrix,
} from '@/tools/tank/lib/toKill'
import type {
  TankHitAspect,
  TankKillMatrixCell,
  TankKillMatrixResult,
  TankTargetFacing,
  TkOutcomeThresholds,
  TkThresholdBandColor,
  TkThresholdSummary,
} from '@/tools/tank/lib/toKill'
import { parseAslUnits } from '@/tools/tank/lib/units'
import {
  ammoUnavailableNote,
  isMortarUnit,
  parseRangeInput,
  stepRangeValue,
} from '@/tools/tank/lib/tankUi'
import { formatSigned } from '@/tools/tank/lib/util'
import { formatProbability } from '@/lib/twoD6'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import type { AslAmmo, AslUnit, AslVehicle } from '@/tools/tank/types'

const contentStore = useContentStore()
const store = useTankToolStore()
const calc = computed(() => store.calculator)

const AMMO_OPTIONS: ReadonlyArray<{ id: AslAmmo; label: string }> = [
  { id: 'AP', label: 'AP' },
  { id: 'APCR', label: 'APCR' },
  { id: 'APDS', label: 'APDS' },
  { id: 'HEAT', label: 'HEAT' },
  { id: 'HE', label: 'HE' },
  { id: 'SMOKE', label: 'SMOKE' },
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
  burning: 'border-red-600/60 bg-red-500/20 text-foreground',
  eliminated: 'border-orange-600/60 bg-orange-500/20 text-foreground',
  immobilize: 'border-amber-500/70 bg-amber-400/25 text-foreground',
  shock: 'border-violet-600/60 bg-violet-500/20 text-foreground',
  dud: 'border-slate-500/60 bg-slate-500/15 text-foreground',
  none: 'border-border bg-muted/40 text-muted-foreground',
}

interface MatrixFacingView {
  facing: TankTargetFacing
  hull: TankKillMatrixCell
  turret: TankKillMatrixCell
}

interface AspectCellEntry {
  aspect: TankHitAspect
  cell: TankKillMatrixCell
}

interface MatrixSelection {
  facing: TankTargetFacing
  aspect: TankHitAspect
}

const units = computed<AslUnit[]>(() =>
  parseAslUnits(contentStore.activeVehicles, contentStore.activeOrdnance),
)
const vehicles = computed<AslVehicle[]>(() =>
  units.value.filter((unit): unit is AslVehicle => unit.kind === 'vehicle'),
)

const attackerUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === calc.value.attackerId) ?? null,
)
const targetUnit = computed<AslUnit | null>(
  () => units.value.find((unit) => unit.id === calc.value.targetId) ?? null,
)

const attackerOptions = computed<AslUnit[]>(() =>
  units.value.filter(
    (unit) => unit.weaponProfile.usable && !isMortarUnit(unit),
  ),
)

const targetOptions = computed<AslUnit[]>(() => vehicles.value)

const ammoAvailability = computed(
  () =>
    attackerUnit.value?.weaponProfile.usable
      ? attackerUnit.value.weaponProfile.ammoAvailability
      : null,
)

function isAmmoDisabled(ammo: AslAmmo): boolean {
  const availability = ammoAvailability.value
  if (!availability) return false
  if (availability[ammo]) return false
  return calc.value.ammo !== ammo
}

function ammoAriaLabel(option: { id: AslAmmo; label: string }): string {
  if (!isAmmoDisabled(option.id)) return option.label
  return `${option.label} — ${ammoUnavailableNote(option.id)}`
}

const matrixResult = computed<TankKillMatrixResult | null>(() => {
  const attacker = attackerUnit.value
  const target = targetUnit.value
  if (!attacker || !target) return null
  return calculateTankKillMatrix({
    attacker: buildToKillAttackerFromUnit(attacker, { ammo: calc.value.ammo }),
    attackerUnit: attacker,
    targetUnit: target,
    ammo: calc.value.ammo,
    range: calc.value.range,
    hullDown: calc.value.hullDown,
  })
})

const displayWarnings = computed<string[]>(() => matrixResult.value?.warnings ?? [])

const legendOpen = ref(false)

function onLegendToggle(event: Event): void {
  legendOpen.value = (event.target as HTMLDetailsElement).open
}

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
    views.push({ facing, hull, turret })
  }
  return views
})

const selection = ref<MatrixSelection | null>(null)

function selectCell(facing: TankTargetFacing, aspect: TankHitAspect): void {
  selection.value = { facing, aspect }
}

function isSelected(facing: TankTargetFacing, aspect: TankHitAspect): boolean {
  return selection.value?.facing === facing && selection.value?.aspect === aspect
}

const selectedCell = computed<TankKillMatrixCell | null>(() => {
  const current = selection.value
  const result = matrixResult.value
  if (!current || !result || !result.available) return null
  return (
    result.cells.find(
      (cell) => cell.facing === current.facing && cell.aspect === current.aspect,
    ) ?? null
  )
})

const selectedWarnings = computed<string[]>(() => selectedCell.value?.warnings ?? [])

interface ThresholdRowView {
  key: string
  label: string
  color: TkThresholdBandColor
  summary: TkThresholdSummary
  rangeText: string
}

const thresholdRows = computed<ThresholdRowView[]>(() => {
  const thresholds: TkOutcomeThresholds | null = selectedCell.value?.thresholds ?? null
  if (!thresholds) return []
  const entries: Array<{ key: string; label?: string; summary: TkThresholdSummary }> = [
    { key: 'burning-wreck', summary: thresholds.burningWreck },
    {
      key: 'eliminated-not-burning',
      label: 'Eliminated',
      summary: thresholds.eliminatedNotBurning,
    },
    { key: 'immobilize', summary: thresholds.immobilize },
    { key: 'automatic-shock', summary: thresholds.automaticShock },
    { key: 'possible-shock', summary: thresholds.possibleShock },
    { key: 'dud', summary: thresholds.dud },
    { key: 'no-effect', summary: thresholds.noEffect },
  ]
  return entries
    .filter(({ summary }) => summary.applies)
    .map(({ key, label, summary }) => ({
      key,
      label: label ?? summary.label,
      color: summary.color,
      summary,
      rangeText: thresholdRangeText(summary),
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
  if (attackerUnit.value) return attackerUnit.value.name
  return calc.value.attackerId ?? 'Attacker'
}

function targetName(): string {
  if (targetUnit.value) return targetUnit.value.name
  return calc.value.targetId ?? 'Target'
}

function cellHeadlineProbability(cell: TankKillMatrixCell): number | null {
  return cell.conditionalKillProbability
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
  const headline = cellHeadlineProbability(cell)
  const headlineText =
    headline !== null
      ? `${formatProbability(headline)} given hit`
      : 'headline unavailable'
  const finalTk =
    cell.finalTk !== null ? `Final TK# ${cell.finalTk}` : 'no Final TK#'
  return `${base}, ${headlineText}, ${finalTk}`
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

function thresholdRangeText(summary: TkThresholdSummary): string {
  if (summary.drValues.length === 0) return ''
  return `DR ${formatDrValues(summary.drValues)}`
}

function formatProbabilityOrDash(probability: number | null): string {
  return probability === null ? '—' : formatProbability(probability)
}

function onAttackerChange(id: string | null): void {
  if (id === null) {
    store.setCalculatorAttacker(null)
    return
  }
  const unit = units.value.find((candidate) => candidate.id === id)
  if (!unit) return
  store.setCalculatorAttacker(unit)
}

function setAmmo(ammo: AslAmmo): void {
  if (isAmmoDisabled(ammo)) return
  calc.value.ammo = ammo
}

function onTargetChange(id: string | null): void {
  if (id === null) {
    store.setCalculatorTarget(null)
    return
  }
  const unit = units.value.find((candidate) => candidate.id === id)
  if (unit?.kind !== 'vehicle') return
  store.setCalculatorTarget(unit)
}

function onRangeInput(event: Event): void {
  calc.value.range = parseRangeInput((event.target as HTMLInputElement).value)
}

function stepRange(delta: number): void {
  calc.value.range = stepRangeValue(calc.value.range, delta)
}

function toggleHullDown(): void {
  calc.value.hullDown = !calc.value.hullDown
}
</script>

<template>
  <div
    data-test="tank-calculator"
    class="@container/tank-calculator flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <h2 class="sr-only">Calculator</h2>

    <div
      data-test="tank-calculator-layout"
      class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 @min-[720px]/tank-calculator:flex-row @min-[720px]/tank-calculator:items-stretch @min-[720px]/tank-calculator:overflow-hidden"
    >
      <div
        data-test="tank-calculator-output"
        class="order-1 flex min-w-0 flex-col gap-3 @min-[720px]/tank-calculator:order-2 @min-[720px]/tank-calculator:min-h-0 @min-[720px]/tank-calculator:w-80 @min-[720px]/tank-calculator:shrink-0 @min-[720px]/tank-calculator:overflow-y-auto"
      >
        <ul
          v-if="displayWarnings.length > 0"
          data-test="tank-calculator-warnings"
          class="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-foreground"
        >
          <li
            v-for="warning in displayWarnings"
            :key="warning"
            data-test="tank-calculator-warning"
          >
            {{ warning }}
          </li>
        </ul>

        <section
          v-if="!attackerUnit || !targetUnit"
          data-test="tank-calculator-empty"
          class="rounded-md border border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground"
        >
          <h3 class="mb-1 text-sm font-semibold text-foreground">
            Choose an attacker and target
          </h3>
          <p v-if="!attackerUnit">
            Select an attacker vehicle or direct-fire ordnance with a usable gun.
          </p>
          <p v-if="!targetUnit">Select a target vehicle.</p>
          <p v-if="attackerOptions.length === 0" class="mt-1">
            No useable gun attack is available in the active content.
          </p>
        </section>

        <section
          v-else-if="!matrixResult || !matrixResult.available"
          data-test="tank-calculator-unavailable"
          class="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
        >
          <h3 class="mb-1 text-sm font-semibold">To Kill unavailable</h3>
          <p data-test="kill-matrix-reason">
            {{ matrixResult?.reason ?? 'The current selections cannot produce a kill result.' }}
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
          class="flex min-w-0 flex-col gap-3"
        >
          <section
            data-test="tank-kill-diagram"
            aria-label="Tank kill zones"
            class="flex flex-col gap-2"
          >
            <section
              v-for="view in facingViews"
              :key="view.facing"
              :data-test="`kill-matrix-zone-${view.facing}`"
              :data-facing="view.facing"
              :aria-label="`${facingLabel(view.facing)} facing`"
              role="group"
              class="flex min-w-0 flex-col gap-1.5 rounded-md border border-border/70 bg-background p-2"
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
                      probabilityBand(cellHeadlineProbability(entry.cell))
                    "
                    :aria-pressed="
                      isSelected(view.facing, entry.aspect) ? 'true' : 'false'
                    "
                    :aria-label="tileAriaLabel(view.facing, entry.aspect, entry.cell)"
                    :class="[
                      'flex min-h-8 min-w-0 flex-col items-start gap-0.5 rounded border p-1.5 text-left text-foreground transition-colors',
                      TILE_BAND_CLASSES[
                        probabilityBand(cellHeadlineProbability(entry.cell))
                      ],
                      isSelected(view.facing, entry.aspect)
                        ? 'ring-2 ring-primary'
                        : 'hover:border-primary/60',
                    ]"
                    @click="selectCell(view.facing, entry.aspect)"
                  >
                    <span
                      class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {{ entry.aspect }}
                    </span>

                    <template
                      v-if="
                        entry.cell.available &&
                        cellHeadlineProbability(entry.cell) !== null
                      "
                    >
                      <span
                        data-test="kill-matrix-tile-headline"
                        class="text-lg leading-tight font-bold tabular-nums text-foreground"
                      >
                        {{ formatProbability(cellHeadlineProbability(entry.cell) ?? 0) }}
                      </span>
                      <span
                        data-test="kill-matrix-tile-tk-line"
                        class="text-[10px] leading-tight text-muted-foreground"
                      >
                        TK# {{ entry.cell.finalTk ?? '—' }} ({{
                          formatProbabilityOrDash(entry.cell.conditionalKillProbability)
                        }})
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
            </section>
          </section>

          <aside
            data-test="kill-matrix-details"
            aria-label="Kill matrix details"
            class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3 text-[11px]"
          >
            <template v-if="selectedCell">
              <div>
                <h3 class="text-xs font-semibold text-foreground">
                  {{ facingLabel(selectedCell.facing) }} {{ selectedCell.aspect }}
                </h3>
              </div>

              <div
                v-if="!selectedCell.available"
                data-test="details-unavailable"
                class="rounded border border-destructive/40 bg-destructive/10 p-2 text-[11px] text-foreground"
              >
                <p class="font-semibold">Unavailable</p>
                <p>{{ selectedCell.unavailableReason ?? 'This cell cannot be calculated.' }}</p>
              </div>

              <section
                v-if="thresholdRows.length > 0"
                data-test="details-thresholds"
                class="border-t border-border/60 pt-2"
              >
                <h4
                  class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Result thresholds
                </h4>
                <ul class="space-y-1">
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
                        {{ formatProbability(row.summary.probability) }}
                      </span>
                    </div>
                    <div v-if="row.rangeText" class="text-[10px]">
                      <span>{{ row.rangeText }}</span>
                    </div>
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
                    <dd
                      data-test="details-tk-final"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ selectedCell.finalTk ?? '—' }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case A</dt>
                    <dd
                      data-test="details-case-a"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatSigned(selectedCell.caseA) }}
                    </dd>
                  </div>
                  <div class="flex items-baseline justify-between gap-1">
                    <dt class="text-muted-foreground">Case D</dt>
                    <dd
                      data-test="details-case-d"
                      class="font-semibold tabular-nums text-foreground"
                    >
                      {{ formatSigned(selectedCell.caseD) }}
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

            <div
              v-else
              data-test="kill-matrix-details-empty"
              class="text-xs text-muted-foreground"
            >
              Select a tile to see To Kill and threshold details.
            </div>
          </aside>

          <details
            data-test="kill-matrix-legend"
            class="rounded-md border border-border/70 bg-background px-2 py-1 text-[10px] leading-snug text-muted-foreground"
            @toggle="onLegendToggle"
          >
            <summary
              data-test="kill-matrix-legend-toggle"
              class="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-foreground"
            >
              <span>Legend &amp; assumptions</span>
              <span class="text-muted-foreground">{{ legendOpen ? 'Hide' : 'Show' }}</span>
            </summary>
            <div class="mt-1 flex flex-col gap-1.5">
              <ul class="list-disc space-y-0.5 pl-4">
                <li>
                  Probabilities are conditioned on a hit. Eliminated excludes Dud (original
                  DR 12) and includes Burning Wreck; Critical Hit (Case C) is not applied by
                  default.
                </li>
                <li>Direct fire only; unit-specific exceptions are not applied.</li>
                <li>
                  Hull Down (HD): only turret hits count; hull cells are unavailable.
                </li>
              </ul>
              <div
                data-test="kill-matrix-probability-legend"
                class="flex flex-wrap gap-1.5"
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
            </div>
          </details>
        </div>
      </div>

      <div
        data-test="tank-calculator-controls"
        class="order-2 flex min-w-0 flex-1 flex-col gap-3 @min-[720px]/tank-calculator:order-1 @min-[720px]/tank-calculator:min-h-0 @min-[720px]/tank-calculator:overflow-y-auto"
      >
        <section
          data-test="tank-calculator-core"
          class="flex min-w-0 flex-col gap-3 rounded-md border border-border/70 bg-background p-3"
        >
          <div class="grid grid-cols-1 gap-2 @min-[480px]/tank-calculator:grid-cols-2">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Attacker</span>
              <TankUnitPicker
                :model-value="calc.attackerId"
                :options="attackerOptions"
                :selected-unit="attackerUnit"
                label="Attacker"
                placeholder="Search attacker…"
                empty-message="No vehicle or direct-fire ordnance with a usable gun is available."
                test-id="tank-calculator-attacker-picker"
                @update:model-value="onAttackerChange"
              />
            </div>

            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">
                Target vehicle
              </span>
              <TankUnitPicker
                :model-value="calc.targetId"
                :options="targetOptions"
                :selected-unit="targetUnit"
                label="Target vehicle"
                placeholder="Search target vehicle…"
                empty-message="No vehicle data is available."
                test-id="tank-calculator-target-picker"
                @update:model-value="onTargetChange"
              />
            </div>
          </div>

          <div class="flex flex-wrap items-end gap-3">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">Range (hexes)</span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-test="tank-calculator-range-decrement"
                  aria-label="Decrease range"
                  :disabled="calc.range <= 0"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                  @click="stepRange(-1)"
                >
                  −
                </button>
                <input
                  type="number"
                  min="0"
                  step="1"
                  data-test="tank-calculator-range"
                  aria-label="Range in hexes"
                  :value="calc.range"
                  class="tank-number-input h-8 w-16 min-w-0 rounded border border-input bg-background px-2 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  @input="onRangeInput"
                />
                <button
                  type="button"
                  data-test="tank-calculator-range-increment"
                  aria-label="Increase range"
                  class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground"
                  @click="stepRange(1)"
                >
                  +
                </button>
              </div>
            </div>

            <div class="flex flex-wrap gap-1" role="group" aria-label="Ammo">
              <button
                v-for="option in AMMO_OPTIONS"
                :key="option.id"
                type="button"
                :data-test="`tank-calculator-ammo-${option.id}`"
                :aria-label="ammoAriaLabel(option)"
                :aria-pressed="calc.ammo === option.id ? 'true' : 'false'"
                :disabled="isAmmoDisabled(option.id)"
                :title="isAmmoDisabled(option.id) ? ammoUnavailableNote(option.id) : undefined"
                class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  calc.ammo === option.id
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="setAmmo(option.id)"
              >
                {{ option.label }}
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-1">
              <button
                type="button"
                data-test="condition-hull-down"
                :aria-pressed="calc.hullDown ? 'true' : 'false'"
                class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
                :class="
                  calc.hullDown
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
                "
                @click="toggleHullDown"
              >
                Hull Down
              </button>
            </div>
          </div>

        </section>

      </div>
    </div>
  </div>
</template>

<style scoped>
.kill-band-pattern-burning {
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    rgba(220, 38, 38, 0.35) 3px 5px
  );
}

.kill-band-pattern-eliminated {
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 3px,
    rgba(234, 88, 12, 0.35) 3px 5px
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
