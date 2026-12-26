<script setup lang="ts">
import { computed } from 'vue'
import { Check, Crosshair, Link2, ShieldCheck } from '@lucide/vue'
import StepBar from '@/components/formations/StepBar.vue'
import { formationStepTotals, formationUsableArtilleryPoints } from '@/lib/formationState'
import type {
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationState,
} from '@/types/formation'

const props = withDefaults(
  defineProps<{
    formation: FormationState
    rosterFormation: FormationRosterFormation
    selected: boolean
    supportNames?: string[]
    independents?: FormationIndependentState[]
    rosterIndependents?: FormationRosterIndependent[]
  }>(),
  {
    supportNames: () => [],
    independents: () => [],
    rosterIndependents: () => [],
  },
)

const emit = defineEmits<{
  select: []
}>()

const totals = computed(() =>
  formationStepTotals(
    props.formation,
    props.rosterFormation,
    props.independents,
    props.rosterIndependents,
  ),
)
const isSpent = computed(() => totals.value.steps === 0)
const segments = computed(() => [
  ...props.formation.units
    .filter((unit) => unit.status === 'in_play')
    .map((unit) => ({
      steps: unit.steps,
      startingSteps:
        props.rosterFormation.units.find((entry) => entry.id === unit.unitId)?.steps ?? unit.steps,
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

const usableArtillery = computed(() =>
  formationUsableArtilleryPoints(props.formation, props.rosterFormation),
)

const fatigueLabel = computed(() =>
  props.formation.fatigue === 'fresh' ? 'Fresh' : `Fat-${props.formation.fatigue}`,
)

const msrLabel = computed(() => {
  switch (props.formation.msrBlockedLevel) {
    case 1:
      return 'MSR Blocked 1'
    case 2:
      return 'MSR Blocked 2'
    default:
      return 'MSR Complete'
  }
})

const supportCount = computed(() =>
  props.supportNames.length > 0
    ? props.supportNames.length
    : props.formation.supportUnitIds.length,
)

const supportTitle = computed(() =>
  props.supportNames.length > 0
    ? `Support: ${props.supportNames.join(', ')}`
    : `${supportCount.value} support units`,
)
</script>

<template>
  <div
    data-test="formation-tile"
    :data-formation-id="formation.formationId"
    :data-done="formation.done ? 'true' : 'false'"
    class="rounded border shadow-sm transition-colors"
    :class="[
      selected
        ? 'border-primary/70 bg-primary/10 ring-1 ring-primary/30'
        : formation.done
          ? 'border-transparent bg-card/60'
          : isSpent
            ? 'border-red-500/40 bg-card/60'
            : 'border-muted-foreground/70 bg-card/60',
      formation.done ? 'brightness-75' : '',
    ]"
  >
    <button
      type="button"
      data-test="formation-tile-select"
      class="flex min-h-[64px] w-full flex-col justify-between gap-1 px-2.5 py-2 text-left"
      :aria-pressed="selected"
      :title="rosterFormation.name"
      @click="emit('select')"
    >
      <span class="line-clamp-2 text-[12px] font-semibold leading-tight text-foreground">
        {{ rosterFormation.name }}
      </span>

      <span class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold tabular-nums text-foreground">
          {{ totals.steps }}
          <span class="font-normal text-muted-foreground">/ {{ totals.startingSteps }}</span>
        </span>
        <span
          v-if="isSpent"
          class="shrink-0 rounded bg-red-500/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-400"
        >
          No steps
        </span>
      </span>

      <StepBar
        data-test="formation-tile-step-bar"
        :steps="totals.steps"
        :starting-steps="totals.startingSteps"
        :segments="segments"
        compact
      />

      <span class="flex min-h-3.5 flex-wrap items-center gap-1 overflow-hidden">
        <span
          data-test="formation-tile-fatigue"
          class="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold"
          :class="
            formation.fatigue === 'fresh'
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'bg-amber-500/15 text-amber-400'
          "
        >
          {{ fatigueLabel }}
        </span>
        <span
          v-if="formation.preparedDefense"
          data-test="formation-tile-prepared-defense"
          class="inline-flex items-center gap-0.5 rounded bg-primary/15 px-1 py-0.5 text-[9px] font-semibold text-primary"
        >
          <ShieldCheck class="h-2.5 w-2.5" />
          PD
        </span>
        <span
          v-if="usableArtillery > 0"
          data-test="formation-tile-artillery"
          class="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-400"
          :title="`Intrinsic ${rosterFormation.intrinsicArtillery} + assigned ${formation.assignedArtilleryPoints} = ${usableArtillery} usable`"
          :aria-label="`Artillery ${usableArtillery}: intrinsic ${rosterFormation.intrinsicArtillery} plus assigned ${formation.assignedArtilleryPoints}`"
        >
          <Crosshair class="h-2.5 w-2.5" />
          <span data-test="formation-tile-artillery-total">{{ usableArtillery }}</span>
          <span data-test="formation-tile-artillery-split" class="font-normal opacity-80">{{ rosterFormation.intrinsicArtillery }}+{{ formation.assignedArtilleryPoints }}</span>
        </span>
        <span
          data-test="formation-tile-msr"
          :data-msr-level="formation.msrBlockedLevel"
          class="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold"
          :class="
            formation.msrBlockedLevel === 0
              ? 'bg-muted text-muted-foreground'
              : 'bg-red-500/15 text-red-400'
          "
        >
          {{ msrLabel }}
        </span>
        <span
          v-if="formation.done"
          data-test="formation-tile-done"
          class="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold text-emerald-400"
        >
          <Check class="h-2.5 w-2.5" />
          Done
        </span>
        <span
          v-if="formation.supportUnitIds.length > 0"
          data-test="formation-tile-support"
          class="inline-flex min-w-0 items-center gap-0.5 rounded bg-muted px-1 py-0.5 text-[9px] font-semibold text-muted-foreground"
          :title="supportTitle"
        >
          <Link2 class="h-2.5 w-2.5 shrink-0" />
          Support {{ supportCount }}
        </span>
      </span>
    </button>
  </div>
</template>
