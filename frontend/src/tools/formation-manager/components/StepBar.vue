<script setup lang="ts">
import { computed } from 'vue'

export interface StepSegment {
  steps: number
  startingSteps: number
}

const props = withDefaults(
  defineProps<{
    steps: number
    startingSteps: number
    compact?: boolean
    segments?: StepSegment[]
    ariaLabel?: string
  }>(),
  {
    compact: false,
    segments: undefined,
    ariaLabel: undefined,
  },
)

const PIP_ROW_CAPACITY = 20

const allPips = computed(() => {
  const segments =
    props.segments !== undefined
      ? props.segments
      : [{ steps: props.steps, startingSteps: props.startingSteps }]

  return segments.flatMap((segment) =>
    Array.from({ length: Math.max(segment.steps, segment.startingSteps, 1) }, (_, index) =>
      pipClass(segment, index),
    ),
  )
})

const rows = computed(() => {
  const result: string[][] = []
  for (let index = 0; index < allPips.value.length; index += PIP_ROW_CAPACITY) {
    result.push(allPips.value.slice(index, index + PIP_ROW_CAPACITY))
  }
  return result
})

function pipClass(segment: StepSegment, index: number): string {
  if (segment.steps === 0) return 'bg-red-500/60'
  if (index >= segment.steps) return 'bg-muted-foreground/15'
  if (index >= segment.startingSteps) return 'bg-amber-400'
  if (segment.steps / Math.max(segment.startingSteps, 1) <= 0.25) return 'bg-red-500'
  if (segment.steps / Math.max(segment.startingSteps, 1) <= 0.5) return 'bg-amber-500'
  return 'bg-emerald-500'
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
      class="flex w-full items-stretch gap-[2px]"
      :class="compact ? 'h-1.5' : 'h-2.5'"
      data-step-row
    >
      <span
        v-for="(pip, pipIndex) in row"
        :key="pipIndex"
        class="min-w-0 flex-1 rounded-[1px] transition-colors"
        :class="pip"
        data-step-pip
      />
    </div>
  </div>
</template>
