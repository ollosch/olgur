<script setup lang="ts">
import { computed } from 'vue'
import { Minus, Plus } from '@lucide/vue'
import StepBar from '@/components/formations/StepBar.vue'

const props = defineProps<{
  unitId: string
  name: string
  steps: number
  startingSteps: number
}>()

const emit = defineEmits<{
  'update-steps': [value: number]
}>()

const lostSteps = computed(() => Math.max(0, props.startingSteps - props.steps))
const isDead = computed(() => props.steps === 0)
const canDecrease = computed(() => props.steps > 0)
const canIncrease = computed(() => props.steps < props.startingSteps)
</script>

<template>
  <div data-test="unit-step-row" :data-unit-id="unitId" class="flex items-center gap-2">
    <div class="min-w-0 flex-1">
      <div class="flex items-baseline gap-1.5">
        <span class="min-w-0 truncate text-[11px] font-medium text-foreground">
          {{ name }}
        </span>
        <span
          v-if="isDead"
          data-test="unit-loss-state"
          class="shrink-0 rounded bg-red-500/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-400"
        >
          Dead
        </span>
        <span
          v-else-if="lostSteps > 0"
          data-test="unit-loss-state"
          class="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-red-400"
        >
          -{{ lostSteps }}
        </span>
        <span class="ml-auto shrink-0 text-[11px] font-bold tabular-nums text-foreground">
          {{ steps }}
          <span class="font-normal text-muted-foreground">/ {{ startingSteps }}</span>
        </span>
      </div>
      <StepBar
        :steps="steps"
        :starting-steps="startingSteps"
        compact
        class="mt-1 max-w-32"
      />
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <button
        type="button"
        data-test="unit-step-decrease"
        class="flex h-7 w-7 items-center justify-center rounded border border-border bg-secondary text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!canDecrease"
        :aria-label="`Remove one step from ${name}`"
        :title="`Remove one step from ${name}`"
        @click="emit('update-steps', steps - 1)"
      >
        <Minus class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        data-test="unit-step-increase"
        class="flex h-7 w-7 items-center justify-center rounded border border-border bg-secondary text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!canIncrease"
        :aria-label="`Add one step to ${name}`"
        :title="`Add one step to ${name}`"
        @click="emit('update-steps', steps + 1)"
      >
        <Plus class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
</template>
