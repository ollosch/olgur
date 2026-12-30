<script setup lang="ts">
import { computed } from 'vue'
import type { FormationStepSegment } from '@/tools/formation-manager/types'

const props = withDefaults(
  defineProps<{
    steps: number
    startingSteps: number
    segments?: FormationStepSegment[]
    ariaLabel?: string
  }>(),
  {
    segments: undefined,
    ariaLabel: undefined,
  },
)

const PIP_ROW_CAPACITY = 20

type StepPipState = 'dead' | 'lost' | 'over' | 'critical' | 'reduced' | 'healthy'

interface StepPip {
  state: StepPipState
  className: string
}

const STEP_PIP_CLASSES: Record<StepPipState, string> = {
  dead: 'bg-red-500/60',
  lost: 'bg-muted-foreground/15',
  over: 'bg-amber-400',
  critical: 'bg-red-500',
  reduced: 'bg-amber-500',
  healthy: 'bg-emerald-500',
}

const allPips = computed((): StepPip[] => {
  const segments =
    props.segments !== undefined
      ? props.segments
      : [{ steps: props.steps, startingSteps: props.startingSteps }]

  return segments.flatMap((segment) =>
    Array.from({ length: Math.max(segment.steps, segment.startingSteps, 1) }, (_, index) => {
      const state = pipState(segment, index)
      return { state, className: STEP_PIP_CLASSES[state] }
    }),
  )
})

const rows = computed((): StepPip[][] => {
  const result: StepPip[][] = []
  for (let index = 0; index < allPips.value.length; index += PIP_ROW_CAPACITY) {
    result.push(allPips.value.slice(index, index + PIP_ROW_CAPACITY))
  }
  return result
})

function pipState(segment: FormationStepSegment, index: number): StepPipState {
  if (segment.steps === 0) return 'dead'
  if (index >= segment.steps) return 'lost'
  if (index >= segment.startingSteps) return 'over'
  if (segment.steps / Math.max(segment.startingSteps, 1) <= 0.25) return 'critical'
  if (segment.steps / Math.max(segment.startingSteps, 1) <= 0.5) return 'reduced'
  return 'healthy'
}
</script>

<template>
  <div
    class="flex w-full flex-col gap-[2px]"
    role="img"
    :aria-label="ariaLabel ?? `${steps} of ${startingSteps} steps remaining`"
  >
    <div
      v-for="(row, rowIndex) in rows"
      :key="rowIndex"
      class="flex h-1.5 w-full items-stretch gap-[2px]"
      data-step-row
    >
      <span
        v-for="(pip, pipIndex) in row"
        :key="pipIndex"
        class="min-w-0 flex-1 rounded-[1px] transition-colors"
        :class="pip.className"
        :data-step-state="pip.state"
        data-step-pip
      />
    </div>
  </div>
</template>
