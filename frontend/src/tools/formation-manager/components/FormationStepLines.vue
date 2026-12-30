<script setup lang="ts">
import { computed } from 'vue'
import StepBar from '@/tools/formation-manager/components/StepBar.vue'
import type { FormationStepSegments, FormationStepTotals } from '@/tools/formation-manager/types'

const props = defineProps<{
  totals: FormationStepTotals
  segments: FormationStepSegments
}>()

const lines = computed(() => [
  {
    key: 'av',
    label: 'AV',
    ...props.totals.av,
    segments: props.segments.av,
  },
  {
    key: 'non-av',
    label: 'Non-AV',
    ...props.totals.nonAv,
    segments: props.segments.nonAv,
  },
])
</script>

<template>
  <div
    class="flex flex-col gap-1"
    role="group"
    :aria-label="`${totals.steps} of ${totals.startingSteps} steps remaining`"
  >
    <div
      v-for="line in lines"
      :key="line.key"
      data-test="formation-step-line"
      :data-step-line="line.key"
      class="flex items-center gap-1.5"
    >
      <StepBar
        class="min-w-0 flex-1"
        :steps="line.steps"
        :starting-steps="line.startingSteps"
        :segments="line.segments"
        :aria-label="`${line.label}: ${line.steps} of ${line.startingSteps} steps remaining`"
        compact
      />
    </div>
  </div>
</template>
