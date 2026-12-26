<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Clock, Crosshair, Link2, Minus, Pencil, Plus, ShieldCheck, Trash2, X } from '@lucide/vue'
import ArtilleryMoveDialog from '@/components/formations/ArtilleryMoveDialog.vue'
import SupportPickerDialog from '@/components/formations/SupportPickerDialog.vue'
import UnitStepRow from '@/components/formations/UnitStepRow.vue'
import ValuePickerDialog from '@/components/formations/ValuePickerDialog.vue'
import {
  defaultFormationDisplayPreferences,
  type FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'
import {
  formationMsrControlClass,
  formationMsrFullLabel,
  formationMsrShortLabel,
  nextFormationMsrBlockedLevel,
} from '@/lib/formationMarkers'
import {
  formationStepTotals,
  formationUsableArtilleryPoints,
} from '@/lib/formationState'
import {
  FORMATION_FATIGUE_LEVELS,
  type FormationArtilleryDestination,
  type FormationFatigue,
  type FormationIndependentState,
  type FormationMsrBlockedLevel,
  type FormationRosterFormation,
  type FormationRosterIndependent,
  type FormationState,
  type FormationSupportCandidate,
  type FormationUnitStatus,
} from '@/types/formation'

const props = withDefaults(
  defineProps<{
    formation: FormationState
    rosterFormation: FormationRosterFormation
    independents?: FormationIndependentState[]
    rosterIndependents?: FormationRosterIndependent[]
    unassignedArtilleryPoints?: number
    artilleryDestinations?: FormationArtilleryDestination[]
    supportCandidates?: FormationSupportCandidate[]
    supportUsedElsewhere?: string[]
    display?: FormationDisplayPreferences
  }>(),
  {
    independents: () => [],
    rosterIndependents: () => [],
    unassignedArtilleryPoints: 0,
    artilleryDestinations: () => [],
    supportCandidates: () => [],
    supportUsedElsewhere: () => [],
    display: () => defaultFormationDisplayPreferences(),
  },
)

const emit = defineEmits<{
  close: []
  remove: []
  'update-fatigue': [value: FormationFatigue]
  'update-prepared-defense': [value: boolean]
  'update-msr': [value: FormationMsrBlockedLevel]
  'update-done': [value: boolean]
  'assign-artillery': []
  'unassign-artillery': []
  'move-artillery': [destinationFormationId: string]
  'update-unit-steps': [unitId: string, steps: number]
  'update-independent-steps': [unitId: string, steps: number]
  'unassign-independent': [unitId: string]
  'update-unit-status': [unitId: string, status: FormationUnitStatus]
  'toggle-support': [unitId: string]
  'clear-support': []
}>()

const editMode = ref(false)
const fatiguePickerOpen = ref(false)
const artilleryMoveOpen = ref(false)
const supportPickerOpen = ref(false)

watch(
  () => props.formation.formationId,
  () => {
    editMode.value = false
  },
)

function closeDetail(): void {
  editMode.value = false
  emit('close')
}

const hasVisibleMarkers = computed(
  () =>
    props.display.fatigue ||
    props.display.preparedDefense ||
    props.display.msr ||
    props.display.done,
)

watch(
  () => props.display.fatigue,
  (visible) => {
    if (!visible) fatiguePickerOpen.value = false
  },
)

watch(
  () => props.display.artillery,
  (visible) => {
    if (!visible) artilleryMoveOpen.value = false
  },
)

const totals = computed(() =>
  formationStepTotals(
    props.formation,
    props.rosterFormation,
    props.independents,
    props.rosterIndependents,
  ),
)

const headerCountsLabel = computed(
  () =>
    `In play · AV ${totals.value.av.steps}/${totals.value.av.startingSteps} · Non-AV ${totals.value.nonAv.steps}/${totals.value.nonAv.startingSteps}`,
)

const unitRows = computed(() => {
  const supportIds = new Set(props.formation.supportUnitIds)
  const intrinsic = props.formation.units
    .filter((unit) => unit.status === 'in_play' && !supportIds.has(unit.unitId))
    .flatMap((unit) => {
      const rosterUnit = props.rosterFormation.units.find((entry) => entry.id === unit.unitId)
      return rosterUnit
        ? [{ source: 'intrinsic' as const, state: unit, roster: rosterUnit }]
        : []
    })
  const independent = props.independents
    .filter(
      (unit) =>
        unit.status === 'in_play' &&
        unit.assignedFormationId === props.formation.formationId &&
        !supportIds.has(unit.unitId),
    )
    .flatMap((unit) => {
      const rosterUnit = props.rosterIndependents.find((entry) => entry.id === unit.unitId)
      return rosterUnit
        ? [{ source: 'independent' as const, state: unit, roster: rosterUnit }]
        : []
    })
  return [...intrinsic, ...independent]
})

const waitingUnits = computed(() =>
  props.formation.units
    .filter((unit) => unit.status === 'waiting')
    .flatMap((unit) => {
      const rosterUnit = props.rosterFormation.units.find((entry) => entry.id === unit.unitId)
      return rosterUnit ? [{ state: unit, roster: rosterUnit }] : []
    }),
)

const supportUnits = computed(() =>
  props.formation.supportUnitIds.flatMap((unitId) => {
    const candidate = props.supportCandidates.find((entry) => entry.unitId === unitId)
    return candidate ? [candidate] : []
  }),
)

const lockedSupportUnitIds = computed(() =>
  props.supportCandidates
    .filter((candidate) => candidate.supportOnly)
    .map((candidate) => candidate.unitId),
)

const supportGroups = computed(() => {
  const intrinsic = props.supportCandidates
    .filter((candidate) => candidate.source === 'intrinsic')
    .map((candidate) => ({ id: candidate.unitId, name: candidate.name }))
  const independent = props.supportCandidates
    .filter((candidate) => candidate.source === 'independent')
    .map((candidate) => ({ id: candidate.unitId, name: candidate.name }))
  const groups = []
  if (intrinsic.length > 0) groups.push({ label: 'Formation units', units: intrinsic })
  if (independent.length > 0) groups.push({ label: 'Independent units', units: independent })
  return groups
})

function fatigueLabel(fatigue: FormationFatigue): string {
  return fatigue === 'fresh' ? 'Fresh' : `Fat-${fatigue}`
}

const fatigueOptions = FORMATION_FATIGUE_LEVELS.map((level) => ({
  value: String(level),
  label: fatigueLabel(level),
}))

const msrShortLabel = computed(() => formationMsrShortLabel(props.formation.msrBlockedLevel))
const msrFullLabel = computed(() => formationMsrFullLabel(props.formation.msrBlockedLevel))
const nextMsrLevel = computed(() =>
  nextFormationMsrBlockedLevel(props.formation.msrBlockedLevel),
)
const msrClass = computed(() =>
  formationMsrControlClass(props.formation.msrBlockedLevel),
)

const fatigueIndex = computed(() => FORMATION_FATIGUE_LEVELS.indexOf(props.formation.fatigue))
const canDecreaseFatigue = computed(() => fatigueIndex.value > 0)
const canIncreaseFatigue = computed(() => fatigueIndex.value < FORMATION_FATIGUE_LEVELS.length - 1)

function stepFatigue(delta: number): void {
  const next = FORMATION_FATIGUE_LEVELS[fatigueIndex.value + delta]
  if (next !== undefined) emit('update-fatigue', next)
}

function chooseFatigue(value: string): void {
  emit('update-fatigue', value === 'fresh' ? 'fresh' : (Number(value) as FormationFatigue))
}

const usableArtillery = computed(() =>
  formationUsableArtilleryPoints(props.formation, props.rosterFormation),
)
const artilleryStepperLabel = computed(
  () =>
    `Artillery: Intrinsic ${props.rosterFormation.intrinsicArtillery}, Assigned ${props.formation.assignedArtilleryPoints}, Total ${usableArtillery.value}, Pool ${props.unassignedArtilleryPoints}`,
)
const canUnassignArtillery = computed(() => props.formation.assignedArtilleryPoints > 0)
const canAssignArtillery = computed(() => props.unassignedArtilleryPoints > 0)
const canMoveArtillery = computed(
  () => props.formation.assignedArtilleryPoints > 0 && props.artilleryDestinations.length > 0,
)

function openArtilleryMove(): void {
  if (canMoveArtillery.value) artilleryMoveOpen.value = true
}

function updateUnitSteps(unitId: string, steps: number): void {
  emit('update-unit-steps', unitId, steps)
}

function updateSupportUnitSteps(unit: FormationSupportCandidate, steps: number): void {
  if (unit.source === 'independent') {
    emit('update-independent-steps', unit.unitId, steps)
  } else {
    emit('update-unit-steps', unit.unitId, steps)
  }
}
</script>

<template>
  <article
    data-test="formation-detail"
    :data-formation-id="formation.formationId"
    :data-done="formation.done ? 'true' : 'false'"
    class="flex min-h-0 flex-col bg-gradient-to-b from-card/30 to-background/60"
  >
    <header
      class="shrink-0 border-b border-t-2 border-border/70 bg-gradient-to-b from-card/60 to-background/95 px-2.5 py-1.5"
    >
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span
              data-test="formation-detail-colour"
              :data-colour="rosterFormation.color"
              class="h-3.5 w-1.5 shrink-0 rounded-sm"
              :style="{ backgroundColor: rosterFormation.color }"
              role="img"
              :aria-label="`Formation colour ${rosterFormation.color}`"
              :title="`Formation colour ${rosterFormation.color}`"
            />
            <h3 class="min-w-0 truncate text-[13px] font-bold leading-tight text-foreground">
              {{ rosterFormation.name }}
            </h3>
          </div>
          <p
            data-test="formation-detail-steps"
            class="text-[9px] uppercase tracking-wide text-muted-foreground tabular-nums"
          >
            {{ headerCountsLabel }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-test="formation-detail-edit-toggle"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded border transition-colors active:bg-muted"
            :class="
              editMode
                ? 'border-primary/60 bg-primary/20 text-primary'
                : 'border-border bg-secondary text-muted-foreground'
            "
            :aria-pressed="editMode"
            aria-label="Edit formation controls"
            title="Edit formation controls"
            @click="editMode = !editMode"
          >
            <Pencil class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-test="close-formation-detail"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted"
            aria-label="Close details"
            @click="closeDetail"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
      <div
        v-if="hasVisibleMarkers"
        data-test="formation-markers"
        class="mt-2 flex flex-wrap items-center gap-1.5 rounded border border-border/70 bg-card/50 px-1.5 py-1"
      >
        <div v-if="display.fatigue" class="flex h-7 items-stretch rounded border border-border bg-secondary">
          <button
            type="button"
            data-test="formation-fatigue-decrease"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
            :disabled="!canDecreaseFatigue"
            aria-label="Reduce fatigue"
            @click="stepFatigue(-1)"
          >
            <Minus class="h-3 w-3" />
          </button>
          <button
            type="button"
            data-test="formation-fatigue-value"
            class="min-w-12 border-x border-border/70 px-1.5 text-center text-[11px] font-bold tabular-nums text-foreground transition-colors active:bg-muted"
            :aria-label="`Fatigue: ${fatigueLabel(formation.fatigue)}`"
            :title="fatigueLabel(formation.fatigue)"
            @click="fatiguePickerOpen = true"
          >
            {{ fatigueLabel(formation.fatigue) }}
          </button>
          <button
            type="button"
            data-test="formation-fatigue-increase"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
            :disabled="!canIncreaseFatigue"
            aria-label="Increase fatigue"
            @click="stepFatigue(1)"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>

        <button
          v-if="display.preparedDefense"
          type="button"
          data-test="formation-prepared-defense"
          class="flex h-7 min-w-0 items-center justify-center gap-1 rounded border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors"
          :class="
            formation.preparedDefense
              ? 'border-primary/60 bg-primary/20 text-primary'
              : 'border-border bg-secondary text-muted-foreground'
          "
          :aria-pressed="formation.preparedDefense"
          aria-label="Prepared Defense"
          title="Prepared Defense"
          @click="emit('update-prepared-defense', !formation.preparedDefense)"
        >
          <ShieldCheck class="h-3 w-3 shrink-0" />
          <span>PD</span>
        </button>

        <button
          v-if="display.msr"
          type="button"
          data-test="formation-msr-cycle"
          :data-msr-level="formation.msrBlockedLevel"
          class="flex h-7 min-w-0 items-center justify-center rounded border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors"
          :class="msrClass"
          :aria-label="msrFullLabel"
          :title="msrFullLabel"
          @click="emit('update-msr', nextMsrLevel)"
        >
          {{ msrShortLabel }}
        </button>

        <button
          v-if="display.done"
          type="button"
          data-test="formation-done-toggle"
          class="flex h-7 min-w-0 items-center justify-center gap-1 rounded border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors"
          :class="
            formation.done
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
              : 'border-border bg-secondary text-muted-foreground'
          "
          :aria-pressed="formation.done"
          aria-label="Done"
          title="Done"
          @click="emit('update-done', !formation.done)"
        >
          <Check class="h-3 w-3 shrink-0" />
          Done
        </button>
      </div>

      <div
        v-if="display.artillery"
        data-test="formation-artillery-control"
        class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-border/70 bg-card/50 px-2 py-1"
      >
        <span class="flex shrink-0 items-center" aria-hidden="true">
          <Crosshair data-test="formation-artillery-icon" class="h-3 w-3 text-sky-400" />
        </span>
        <div
          data-test="formation-artillery-stepper"
          role="group"
          :aria-label="artilleryStepperLabel"
          :title="artilleryStepperLabel"
          class="flex h-7 shrink-0 items-stretch rounded border border-border bg-secondary"
        >
          <button
            type="button"
            data-test="formation-artillery-increase"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
            :disabled="!canAssignArtillery"
            aria-label="Assign one artillery point from the pool"
            title="Assign one generic artillery point from the side pool"
            @click="emit('assign-artillery')"
          >
            <Plus class="h-3 w-3" />
          </button>
          <button
            type="button"
            data-test="formation-artillery-value"
            class="min-w-9 border-x border-border/70 px-1.5 text-center text-[11px] font-bold tabular-nums text-foreground transition-colors active:bg-muted disabled:opacity-40"
            :disabled="!canMoveArtillery"
            :aria-label="
              canMoveArtillery
                ? 'Move assigned artillery point'
                : 'No assigned artillery point to move'
            "
            :title="
              canMoveArtillery
                ? 'Move one assigned artillery point to another formation'
                : 'No assigned artillery point to move'
            "
            @click="openArtilleryMove"
          >
            {{ formation.assignedArtilleryPoints }}
          </button>
          <button
            type="button"
            data-test="formation-artillery-decrease"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
            :disabled="!canUnassignArtillery"
            aria-label="Return one assigned artillery point to the pool"
            title="Return one assigned artillery point to the side pool"
            @click="emit('unassign-artillery')"
          >
            <Minus class="h-3 w-3" />
          </button>
        </div>
        <span
          data-test="formation-artillery-summary"
          class="shrink-0 text-[11px] tabular-nums text-muted-foreground"
        >
          <span aria-hidden="true" class="font-semibold text-sky-400">+</span
          >{{ ' ' }}<span data-test="formation-artillery-intrinsic" class="font-medium text-foreground">{{
            rosterFormation.intrinsicArtillery
          }}</span
          >{{ ' : ' }}<span
            data-test="formation-artillery-total"
            class="text-[11px] font-bold tabular-nums text-foreground"
            >{{ usableArtillery }}</span
          >
        </span>
      </div>

      <div
        data-test="formation-support-section"
        class="mt-2 rounded border border-border/70 bg-card/50 px-2 py-1.5"
      >
        <div class="flex items-center gap-2">
          <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Support
          </span>
          <span class="text-[9px] tabular-nums text-muted-foreground">
            {{ supportUnits.length }}
          </span>
          <button
            type="button"
            data-test="formation-support-open-picker"
            class="ml-auto inline-flex h-6 shrink-0 items-center gap-1 rounded px-1 text-[10px] font-semibold text-primary transition-colors active:bg-muted"
            :aria-label="supportUnits.length > 0 ? 'Edit support' : 'Assign support'"
            :title="supportUnits.length > 0 ? 'Edit support' : 'Assign support'"
            @click="supportPickerOpen = true"
          >
            <Link2 class="h-3 w-3 shrink-0" />
            {{ supportUnits.length > 0 ? 'Edit' : 'Assign support' }}
          </button>
        </div>

        <div v-if="supportUnits.length > 0" class="mt-1 space-y-1">
          <div
            v-for="unit in supportUnits"
            :key="unit.unitId"
            data-test="formation-support-row"
            :data-unit-id="unit.unitId"
            :data-support-source="unit.source"
            class="flex items-center gap-1 rounded bg-muted/60 px-1.5 py-1"
          >
            <UnitStepRow
              class="min-w-0 flex-1"
              :unit-id="unit.unitId"
              :name="unit.name"
              :steps="unit.steps"
              :starting-steps="unit.startingSteps"
              @update-steps="updateSupportUnitSteps(unit, $event)"
            />
            <button
              type="button"
              data-test="formation-support-remove"
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              :disabled="lockedSupportUnitIds.includes(unit.unitId)"
              :aria-label="`Remove ${unit.name} from support`"
              :title="
                lockedSupportUnitIds.includes(unit.unitId)
                  ? 'Support-only units must stay in Support while in play'
                  : `Remove ${unit.name} from support`
              "
              @click="emit('toggle-support', unit.unitId)"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <p v-else data-test="formation-support-empty" class="mt-0.5 text-[10px] text-muted-foreground">
          No support assigned
        </p>
      </div>

      <div class="mt-2">
        <div class="mb-0.5 flex items-center justify-between">
          <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Units
          </span>
          <span data-test="formation-unit-count" class="text-[9px] text-muted-foreground">
            {{ unitRows.length }} units
          </span>
        </div>
        <div class="divide-y divide-border/50">
          <div
            v-for="unit in unitRows"
            :key="unit.state.unitId"
            data-test="formation-unit-row"
            :data-unit-id="unit.state.unitId"
            :data-assigned="unit.source === 'independent' ? 'true' : 'false'"
            :data-source="unit.source"
            class="py-1.5"
          >
            <div class="flex items-center gap-2">
              <UnitStepRow
                class="min-w-0 flex-1"
                :unit-id="unit.state.unitId"
                :name="unit.roster.name"
                :steps="unit.state.steps"
                :starting-steps="unit.roster.steps"
                :assigned="unit.source === 'independent'"
                @update-steps="
                  unit.source === 'independent'
                    ? emit('update-independent-steps', unit.state.unitId, $event)
                    : updateUnitSteps(unit.state.unitId, $event)
                "
              />
              <button
                v-if="unit.source === 'intrinsic' && editMode"
                type="button"
                data-test="formation-unit-move-to-waiting"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted"
                :aria-label="`Move ${unit.roster.name} to waiting`"
                :title="`Move ${unit.roster.name} to waiting`"
                @click="emit('update-unit-status', unit.state.unitId, 'waiting')"
              >
                <Clock class="h-3.5 w-3.5" />
              </button>
              <button
                v-else-if="unit.source === 'independent'"
                type="button"
                data-test="formation-unit-unassign"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="unit.roster.supportOnly"
                :aria-label="
                  unit.roster.supportOnly
                    ? `Support-only units must stay assigned while in play: ${unit.roster.name}`
                    : `Unassign ${unit.roster.name}`
                "
                :title="
                  unit.roster.supportOnly
                    ? 'Support-only units must stay assigned to a formation while in play; move to waiting to unassign'
                    : `Unassign ${unit.roster.name}`
                "
                @click="emit('unassign-independent', unit.state.unitId)"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="editMode"
        data-test="formation-waiting-section"
        class="mt-2 rounded border border-dashed border-amber-500/40 bg-amber-500/5 px-2 py-1.5"
      >
        <div class="flex items-center gap-2">
          <span
            class="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-amber-400"
          >
            <Clock class="h-3 w-3" />
            Waiting / Arrivals
          </span>
          <span class="ml-auto text-[9px] tabular-nums text-muted-foreground">
            {{ waitingUnits.length }}
          </span>
        </div>
        <div v-if="waitingUnits.length > 0" class="mt-1 divide-y divide-amber-500/20">
          <div
            v-for="unit in waitingUnits"
            :key="unit.state.unitId"
            data-test="formation-waiting-row"
            :data-unit-id="unit.state.unitId"
            class="flex items-center gap-2 py-1"
          >
            <div class="min-w-0 flex-1">
              <span class="block truncate text-[11px] font-medium text-foreground">
                {{ unit.roster.name }}
              </span>
              <span
                data-test="formation-waiting-steps"
                class="block text-[10px] tabular-nums text-muted-foreground"
              >
                {{ unit.state.steps }} / {{ unit.roster.steps }} steps
              </span>
            </div>
            <button
              type="button"
              data-test="formation-unit-move-into-play"
              class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-primary/50 bg-primary/10 px-2 text-[10px] font-semibold text-primary transition-colors active:bg-primary/20"
              :aria-label="`Move ${unit.roster.name} into play`"
              :title="`Move ${unit.roster.name} into play`"
              @click="emit('update-unit-status', unit.state.unitId, 'in_play')"
            >
              Into play
            </button>
          </div>
        </div>
        <p
          v-else
          data-test="formation-waiting-empty"
          class="mt-0.5 text-[10px] text-muted-foreground"
        >
          No waiting units
        </p>
      </div>

      <div class="mt-3">
        <button
          type="button"
          data-test="remove-formation"
          class="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-2 text-[10px] font-semibold text-red-400 transition-colors active:bg-red-500/20"
          @click="emit('remove')"
        >
          <Trash2 class="h-3.5 w-3.5" />
          Remove from play
        </button>
      </div>
    </div>

    <SupportPickerDialog
      v-model:open="supportPickerOpen"
      :groups="supportGroups"
      :selected="formation.supportUnitIds"
      :disabled="supportUsedElsewhere"
      :locked="lockedSupportUnitIds"
      @toggle="emit('toggle-support', $event)"
      @clear="emit('clear-support')"
    />
    <ValuePickerDialog
      v-if="display.fatigue"
      v-model:open="fatiguePickerOpen"
      title="Fatigue"
      description="Fresh, then Fat-0 through Fat-4."
      :options="fatigueOptions"
      :selected="String(formation.fatigue)"
      @select="chooseFatigue"
    />
    <ArtilleryMoveDialog
      v-if="display.artillery"
      v-model:open="artilleryMoveOpen"
      :source-name="rosterFormation.name"
      :destinations="artilleryDestinations"
      @select="emit('move-artillery', $event)"
    />
  </article>
</template>
