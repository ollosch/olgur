<script setup lang="ts">
import { computed } from 'vue'
import { Minus, Plus } from '@lucide/vue'
import StepBar from '@/tools/formation-manager/components/StepBar.vue'

const props = withDefaults(
  defineProps<{
    unitId: string
    name: string
    steps: number
    startingSteps: number
    assigned?: boolean
  }>(),
  {
    assigned: false,
  },
)

const emit = defineEmits<{
  'update-steps': [value: number]
}>()

const lostSteps = computed(() => Math.max(0, props.startingSteps - props.steps))
const isDead = computed(() => props.steps === 0)
const canDecrease = computed(() => props.steps > 0)
const canIncrease = computed(() => props.steps < props.startingSteps)
</script>

<template>
  <div
    data-test="unit-step-row"
    :data-unit-id="unitId"
    class="@container/unit-row flex items-center gap-2"
  >
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <div
        data-test="unit-step-bands"
        class="flex min-w-0 flex-1 flex-col gap-1 @min-[240px]/unit-row:flex-row @min-[240px]/unit-row:items-center"
      >
        <div class="flex min-w-0 items-center gap-1.5">
          <span
            data-test="unit-step-name"
            class="min-w-0 truncate text-[11px] font-medium text-foreground"
          >
            {{ name }}
          </span>
          <span data-test="unit-badge-slot" class="flex shrink-0 items-center gap-1">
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
            <span
              v-if="assigned"
              data-test="formation-unit-assigned-badge"
              class="shrink-0 rounded bg-primary/15 px-1 py-0.5 text-[9px] font-semibold text-primary"
              title="Assigned independent unit"
            >
              Assigned
            </span>
          </span>
        </div>
        <StepBar
          data-test="unit-step-pips"
          :steps="steps"
          :starting-steps="startingSteps"
          compact
          class="max-w-32 min-w-0 @min-[240px]/unit-row:max-w-none @min-[240px]/unit-row:flex-1"
        />
      </div>
      <span
        data-test="unit-step-count"
        class="w-12 shrink-0 text-center text-[11px] font-bold tabular-nums text-foreground"
      >
        {{ steps }}
        <span class="font-normal text-muted-foreground">/ {{ startingSteps }}</span>
      </span>
    </div>

    <div class="flex shrink-0 items-center gap-1">
      <button
        type="button"
        data-test="unit-step-decrease"
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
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
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-secondary text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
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
