<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Clock, Crosshair, Link2, Minus, Plus, ShieldCheck, Trash2, X } from '@lucide/vue'
import ArtilleryMoveDialog from '@/components/formations/ArtilleryMoveDialog.vue'
import StepBar from '@/components/formations/StepBar.vue'
import SupportPickerDialog from '@/components/formations/SupportPickerDialog.vue'
import UnitStepRow from '@/components/formations/UnitStepRow.vue'
import ValuePickerDialog from '@/components/formations/ValuePickerDialog.vue'
import { formationStepTotals, formationUsableArtilleryPoints } from '@/lib/formationState'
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
  }>(),
  {
    independents: () => [],
    rosterIndependents: () => [],
    unassignedArtilleryPoints: 0,
    artilleryDestinations: () => [],
    supportCandidates: () => [],
    supportUsedElsewhere: () => [],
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
  'update-unit-status': [unitId: string, status: FormationUnitStatus]
  'toggle-support': [unitId: string]
  'clear-support': []
}>()

const fatiguePickerOpen = ref(false)
const artilleryMoveOpen = ref(false)
const supportPickerOpen = ref(false)

const totals = computed(() =>
  formationStepTotals(
    props.formation,
    props.rosterFormation,
    props.independents,
    props.rosterIndependents,
  ),
)

const units = computed(() =>
  props.formation.units
    .filter((unit) => unit.status === 'in_play')
    .flatMap((unit) => {
      const rosterUnit = props.rosterFormation.units.find((entry) => entry.id === unit.unitId)
      return rosterUnit ? [{ state: unit, roster: rosterUnit }] : []
    }),
)

const unitSegments = computed(() => [
  ...units.value.map((unit) => ({
    steps: unit.state.steps,
    startingSteps: unit.roster.steps,
  })),
  ...props.independents
    .filter(
      (independent) =>
        independent.status === 'in_play' &&
        independent.assignedFormationId === props.formation.formationId,
    )
    .flatMap((independent) => {
      const rosterIndependent = props.rosterIndependents.find(
        (entry) => entry.id === independent.unitId,
      )
      return rosterIndependent
        ? [{ steps: independent.steps, startingSteps: rosterIndependent.steps }]
        : []
    }),
])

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

const msrOptions: Array<{
  level: FormationMsrBlockedLevel
  label: string
  ariaLabel: string
}> = [
  { level: 0, label: 'Complete', ariaLabel: 'MSR Complete' },
  { level: 1, label: 'Blocked Level 1', ariaLabel: 'MSR Blocked Level 1' },
  { level: 2, label: 'Blocked Level 2', ariaLabel: 'MSR Blocked Level 2' },
]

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
          <h3 class="truncate text-[13px] font-bold leading-tight text-foreground">
            {{ rosterFormation.name }}
          </h3>
          <p
            data-test="formation-detail-steps"
            class="text-[9px] uppercase tracking-wide text-muted-foreground"
          >
            In play ·
            <span class="tabular-nums">{{ totals.steps }} / {{ totals.startingSteps }}</span>
            steps
          </p>
          <StepBar
            data-test="formation-detail-step-bar"
            :steps="totals.steps"
            :starting-steps="totals.startingSteps"
            :segments="unitSegments"
            compact
            class="mt-1"
          />
        </div>
        <button
          type="button"
          data-test="close-formation-detail"
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted"
          aria-label="Close details"
          @click="emit('close')"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
      <div data-test="formation-markers" class="mt-2 space-y-1.5">
        <div class="flex items-center gap-2 rounded border border-border/70 bg-card/50 px-2 py-1">
          <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            Fatigue
          </span>
          <div class="ml-auto flex h-7 items-stretch rounded border border-border bg-secondary">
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
              aria-label="Choose fatigue"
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
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-test="formation-prepared-defense"
            class="flex h-8 min-w-0 items-center justify-center gap-1 rounded border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors"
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
            <span class="truncate">Prepared Defense</span>
          </button>

          <button
            type="button"
            data-test="formation-done-toggle"
            class="flex h-8 min-w-0 items-center justify-center gap-1 rounded border px-1.5 text-[10px] font-bold uppercase tracking-wide transition-colors"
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
          data-test="formation-artillery-control"
          class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-border/70 bg-card/50 px-2 py-1"
        >
          <span
            class="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <Crosshair class="h-3 w-3 text-sky-400" />
            Artillery
          </span>
          <span
            data-test="formation-artillery-intrinsic"
            class="text-[9px] tabular-nums text-muted-foreground"
          >
            Intrinsic {{ rosterFormation.intrinsicArtillery }}
          </span>
          <span
            data-test="formation-artillery-total"
            class="text-[9px] tabular-nums text-muted-foreground"
          >
            Total {{ usableArtillery }}
          </span>
          <span
            data-test="formation-artillery-pool"
            class="text-[9px] tabular-nums text-muted-foreground"
          >
            Pool {{ unassignedArtilleryPoints }}
          </span>
          <div class="ml-auto flex items-center gap-1.5">
            <span class="text-[9px] text-muted-foreground">Assigned</span>
            <div class="flex h-7 items-stretch rounded border border-border bg-secondary">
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
                data-test="formation-artillery-increase"
                class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
                :disabled="!canAssignArtillery"
                aria-label="Assign one artillery point from the pool"
                title="Assign one generic artillery point from the side pool"
                @click="emit('assign-artillery')"
              >
                <Plus class="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        <div
          data-test="formation-msr-control"
          class="rounded border border-border/70 bg-card/50 px-2 py-1"
        >
          <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            MSR
          </span>
          <div role="group" aria-label="MSR status" class="mt-1 grid grid-cols-3 gap-1">
            <button
              v-for="option in msrOptions"
              :key="option.level"
              type="button"
              data-test="formation-msr-option"
              :data-msr-level="option.level"
              class="min-h-8 rounded border px-1 py-1 text-[9px] font-semibold leading-tight transition-colors"
              :class="
                formation.msrBlockedLevel === option.level
                  ? option.level === 0
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                    : 'border-red-500/60 bg-red-500/15 text-red-400'
                  : 'border-border bg-secondary text-muted-foreground'
              "
              :aria-pressed="formation.msrBlockedLevel === option.level"
              :aria-label="option.ariaLabel"
              @click="emit('update-msr', option.level)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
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
          <span class="text-[9px] text-muted-foreground">{{ units.length }} units</span>
        </div>
        <div class="divide-y divide-border/50">
          <div
            v-for="unit in units"
            :key="unit.state.unitId"
            data-test="formation-unit-row"
            :data-unit-id="unit.state.unitId"
            class="py-1.5"
          >
            <div class="flex items-center gap-2">
              <UnitStepRow
                class="min-w-0 flex-1"
                :unit-id="unit.state.unitId"
                :name="unit.roster.name"
                :steps="unit.state.steps"
                :starting-steps="unit.roster.steps"
                @update-steps="updateUnitSteps(unit.state.unitId, $event)"
              />
              <button
                type="button"
                data-test="formation-unit-move-to-waiting"
                class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors active:bg-muted"
                :aria-label="`Move ${unit.roster.name} to waiting`"
                :title="`Move ${unit.roster.name} to waiting`"
                @click="emit('update-unit-status', unit.state.unitId, 'waiting')"
              >
                <Clock class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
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
      v-model:open="fatiguePickerOpen"
      title="Fatigue"
      description="Fresh, then Fat-0 through Fat-4."
      :options="fatigueOptions"
      :selected="String(formation.fatigue)"
      @select="chooseFatigue"
    />
    <ArtilleryMoveDialog
      v-model:open="artilleryMoveOpen"
      :source-name="rosterFormation.name"
      :destinations="artilleryDestinations"
      @select="emit('move-artillery', $event)"
    />
  </article>
</template>
