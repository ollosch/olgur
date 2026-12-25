<script setup lang="ts">
import { computed } from 'vue'
import StepBar from '@/components/formations/StepBar.vue'
import { formationStepTotals } from '@/lib/formationState'
import type { FormationRosterFormation, FormationState } from '@/types/formation'

const props = defineProps<{
  formation: FormationState
  rosterFormation: FormationRosterFormation
  selected: boolean
}>()

const emit = defineEmits<{
  select: []
}>()

const totals = computed(() => formationStepTotals(props.formation, props.rosterFormation))
const isSpent = computed(() => totals.value.steps === 0)
const segments = computed(() =>
  props.formation.units
    .filter((unit) => unit.status === 'in_play')
    .map((unit) => ({
      steps: unit.steps,
      startingSteps:
        props.rosterFormation.units.find((entry) => entry.id === unit.unitId)?.steps ?? unit.steps,
    })),
)
</script>

<template>
  <div
    data-test="formation-tile"
    :data-formation-id="formation.formationId"
    class="rounded border shadow-sm transition-colors"
    :class="
      selected
        ? 'border-primary/70 bg-primary/10 ring-1 ring-primary/30'
        : formation.done
          ? 'border-transparent bg-card/60 brightness-75'
          : isSpent
            ? 'border-red-500/40 bg-card/60'
            : 'border-muted-foreground/70 bg-card/60'
    "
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
        :steps="totals.steps"
        :starting-steps="totals.startingSteps"
        :segments="segments"
        compact
      />
    </button>
  </div>
</template>
