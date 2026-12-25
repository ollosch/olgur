<script setup lang="ts">
import { computed } from 'vue'
import { Trash2, X } from '@lucide/vue'
import StepBar from '@/components/formations/StepBar.vue'
import { formationStepTotals } from '@/lib/formationState'
import type { FormationRosterFormation, FormationState } from '@/types/formation'

const props = defineProps<{
  formation: FormationState
  rosterFormation: FormationRosterFormation
}>()

const emit = defineEmits<{
  close: []
  remove: []
}>()

const totals = computed(() => formationStepTotals(props.formation, props.rosterFormation))

const units = computed(() =>
  props.formation.units
    .filter((unit) => unit.status === 'in_play')
    .flatMap((unit) => {
      const rosterUnit = props.rosterFormation.units.find((entry) => entry.id === unit.unitId)
      return rosterUnit ? [{ state: unit, roster: rosterUnit }] : []
    }),
)
</script>

<template>
  <article
    data-test="formation-detail"
    :data-formation-id="formation.formationId"
    class="flex min-h-0 flex-col bg-gradient-to-b from-card/30 to-background/60"
  >
    <header
      class="shrink-0 border-b border-t-2 border-border/70 bg-gradient-to-b from-card/60 to-background/95 px-2.5 py-1.5"
    >
      <div class="flex items-center gap-2">
        <div class="min-w-0 flex-1">
          <h3 class="truncate text-[13px] font-bold leading-tight text-foreground">
            {{ rosterFormation.name }}
          </h3>
          <p class="text-[9px] uppercase tracking-wide text-muted-foreground">
            In play ·
            <span class="tabular-nums">{{ totals.steps }} / {{ totals.startingSteps }}</span>
            steps
          </p>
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
            class="flex flex-col gap-1 py-1.5"
          >
            <div class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                {{ unit.roster.name }}
              </span>
              <span class="shrink-0 text-[11px] font-bold tabular-nums text-foreground">
                {{ unit.state.steps }}
                <span class="font-normal text-muted-foreground">/ {{ unit.roster.steps }}</span>
              </span>
            </div>
            <StepBar
              :steps="unit.state.steps"
              :starting-steps="unit.roster.steps"
              compact
            />
          </div>
        </div>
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
  </article>
</template>
