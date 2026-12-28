<script setup lang="ts">
import { computed } from 'vue'
import { Crosshair, Target } from '@lucide/vue'
import { useTankToolStore } from '@/stores/tankTool'
import type { AslUnit } from '@/types/asl'

const props = defineProps<{
  unit: AslUnit
}>()

const store = useTankToolStore()

const targetDisabled = computed(() => props.unit.kind !== 'vehicle')
const targetDisabledReason = 'unavailable for Ordnance units (vehicles only)'

const firerLabel = computed(() => `Set ${props.unit.name} as firer`)
const targetLabel = computed(() =>
  targetDisabled.value
    ? `Set ${props.unit.name} as target — ${targetDisabledReason}`
    : `Set ${props.unit.name} as target`,
)

function setAsFirer(): void {
  store.setCalculatorAttacker(props.unit)
  store.setActiveView('calculator')
}

function setAsTarget(): void {
  if (props.unit.kind !== 'vehicle') return
  store.setCalculatorTarget(props.unit)
  store.setActiveView('calculator')
}
</script>

<template>
  <div
    data-test="tank-reference-quick-actions"
    role="group"
    :aria-label="`Calculator quick actions for ${props.unit.name}`"
    class="flex shrink-0 items-center gap-0.5"
  >
    <button
      type="button"
      data-test="tank-reference-set-firer"
      :aria-label="firerLabel"
      :title="firerLabel"
      class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      @click.stop="setAsFirer"
    >
      <Crosshair class="h-3.5 w-3.5" aria-hidden="true" />
    </button>
    <button
      type="button"
      data-test="tank-reference-set-target"
      :aria-label="targetLabel"
      :title="targetLabel"
      :disabled="targetDisabled"
      class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-border bg-secondary text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
      @click.stop="setAsTarget"
    >
      <Target class="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  </div>
</template>
