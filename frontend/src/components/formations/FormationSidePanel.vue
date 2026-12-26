<script setup lang="ts">
import { computed } from 'vue'
import { Crosshair, Minus, Plus, Swords } from '@lucide/vue'
import FormationDeadPoolSection from '@/components/formations/FormationDeadPoolSection.vue'
import FormationIndependentSection from '@/components/formations/FormationIndependentSection.vue'
import FormationTile from '@/components/formations/FormationTile.vue'
import { deriveDeadPoolForSide, formationStepTotals } from '@/lib/formationState'
import { sortByFormationName } from '@/lib/formationRoster'
import type {
  FormationDeadPoolEntry,
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterSide,
  FormationState,
  FormationUnitStatus,
} from '@/types/formation'

const props = withDefaults(
  defineProps<{
    side: FormationRosterSide
    formations: FormationState[]
    unassignedArtilleryPoints?: number
    independents?: FormationIndependentState[]
    selectedId: string | null
    availableCount: number
  }>(),
  { unassignedArtilleryPoints: 0, independents: () => [] },
)

const emit = defineEmits<{
  select: [formationId: string]
  add: []
  'adjust-artillery-pool': [delta: number]
  'update-independent-status': [unitId: string, status: FormationUnitStatus]
  'update-independent-steps': [unitId: string, steps: number]
  'assign-independent': [unitId: string, formationId: string | null]
  'restore-dead-pool-unit': [entry: FormationDeadPoolEntry]
}>()

const rosterById = computed((): Map<string, FormationRosterFormation> => {
  const map = new Map<string, FormationRosterFormation>()
  for (const formation of props.side.formations) map.set(formation.id, formation)
  return map
})

const rosterUnitNames = computed((): Map<string, string> => {
  const map = new Map<string, string>()
  for (const formation of props.side.formations) {
    for (const unit of formation.units) map.set(unit.id, unit.name)
  }
  for (const independent of props.side.independents) map.set(independent.id, independent.name)
  return map
})

const tiles = computed(() =>
  sortByFormationName(
    props.formations.flatMap((formation) => {
      const rosterFormation = rosterById.value.get(formation.formationId)
      if (!rosterFormation) return []
      const supportNames = formation.supportUnitIds.map(
        (unitId) => rosterUnitNames.value.get(unitId) ?? unitId,
      )
      return [{ formation, rosterFormation, supportNames }]
    }),
    (tile) => tile.rosterFormation.name,
  ),
)

const totals = computed(() => {
  const totals = {
    steps: 0,
    startingSteps: 0,
    av: { steps: 0, startingSteps: 0 },
    nonAv: { steps: 0, startingSteps: 0 },
  }
  for (const tile of tiles.value) {
    const tileTotals = formationStepTotals(
      tile.formation,
      tile.rosterFormation,
      props.independents,
      props.side.independents,
    )
    totals.steps += tileTotals.steps
    totals.startingSteps += tileTotals.startingSteps
    totals.av.steps += tileTotals.av.steps
    totals.av.startingSteps += tileTotals.av.startingSteps
    totals.nonAv.steps += tileTotals.nonAv.steps
    totals.nonAv.startingSteps += tileTotals.nonAv.startingSteps
  }
  return totals
})

const unitCount = computed(() =>
  tiles.value.reduce(
    (sum, tile) =>
      sum + tile.formation.units.filter((unit) => unit.status === 'in_play').length,
    0,
  ),
)

const artilleryTotal = computed(
  () =>
    props.unassignedArtilleryPoints +
    props.formations.reduce((sum, formation) => sum + formation.assignedArtilleryPoints, 0),
)

const deadPool = computed(() =>
  deriveDeadPoolForSide(props.side, props.formations, props.independents),
)

const accentClass = computed(() =>
  props.side.id === 'allies' ? 'text-sky-400' : 'text-amber-400',
)
const borderClass = computed(() =>
  props.side.id === 'allies' ? 'border-t-sky-500/70' : 'border-t-amber-500/70',
)

function updateIndependentStatus(unitId: string, status: FormationUnitStatus): void {
  emit('update-independent-status', unitId, status)
}

function updateIndependentSteps(unitId: string, steps: number): void {
  emit('update-independent-steps', unitId, steps)
}

function assignIndependent(unitId: string, formationId: string | null): void {
  emit('assign-independent', unitId, formationId)
}
</script>

<template>
  <section
    data-test="formation-side-panel"
    :data-side-id="side.id"
    class="flex min-h-0 min-w-0 flex-1 flex-col bg-gradient-to-b from-card/30 to-background/60"
  >
    <header
      class="shrink-0 border-b border-t-2 border-border/70 bg-gradient-to-b from-card/60 to-card/30 px-2.5 py-1.5"
      :class="borderClass"
    >
      <div class="flex items-center gap-2">
        <span class="text-[11px] font-bold uppercase tracking-[0.14em]" :class="accentClass">
          {{ side.name }}
        </span>
        <span
          data-test="formation-side-totals"
          class="text-[10px] font-semibold tabular-nums text-muted-foreground"
        >
          {{ tiles.length }} fm · {{ unitCount }} units · AV {{ totals.av.steps }}/{{
            totals.av.startingSteps
          }}
          · Non-AV {{ totals.nonAv.steps }}/{{ totals.nonAv.startingSteps }}
        </span>
        <button
          type="button"
          data-test="add-formation-button"
          :data-side-id="side.id"
          class="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded border border-border/80 bg-secondary px-2 text-[10px] font-semibold text-muted-foreground transition-colors active:bg-muted disabled:opacity-40"
          :disabled="availableCount === 0"
          :aria-label="`Add ${side.name} formations`"
          @click="emit('add')"
        >
          <Plus class="h-3 w-3" />
          {{ availableCount }}
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
      <div
        data-test="artillery-pool"
        :data-side-id="side.id"
        class="mb-2 flex items-center gap-2 rounded border border-border/70 bg-card/50 px-2 py-1"
      >
        <span
          class="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          <Crosshair class="h-3 w-3 text-sky-400" />
          Artillery pool
        </span>
        <span data-test="artillery-pool-total" class="text-[9px] text-muted-foreground">
          Total {{ artilleryTotal }}
        </span>
        <div class="ml-auto flex h-7 items-stretch rounded border border-border bg-secondary">
          <button
            type="button"
            data-test="artillery-pool-decrease"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
            :disabled="unassignedArtilleryPoints <= 0"
            :aria-label="`Decrease ${side.name} unassigned artillery points`"
            title="Remove one unassigned artillery point"
            @click="emit('adjust-artillery-pool', -1)"
          >
            <Minus class="h-3 w-3" />
          </button>
          <span
            data-test="artillery-pool-value"
            class="flex min-w-7 items-center justify-center border-x border-border/70 px-1.5 text-center text-[11px] font-bold tabular-nums text-foreground"
            :aria-label="`${side.name} unassigned artillery points`"
          >
            {{ unassignedArtilleryPoints }}
          </span>
          <button
            type="button"
            data-test="artillery-pool-increase"
            class="flex h-full w-6 items-center justify-center text-muted-foreground transition-colors active:bg-muted"
            :aria-label="`Increase ${side.name} unassigned artillery points`"
            title="Add one unassigned artillery point"
            @click="emit('adjust-artillery-pool', 1)"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        v-if="tiles.length === 0"
        data-test="formation-side-empty"
        class="rounded-md border border-dashed border-border/70 px-3 py-6 text-center"
      >
        <Swords class="mx-auto h-6 w-6 text-muted-foreground/40" />
        <p class="mt-1.5 text-xs font-semibold text-foreground">No formations in play</p>
        <p class="mt-0.5 text-[10px] text-muted-foreground">
          Add {{ side.name }} formations from the roster.
        </p>
      </div>

      <div
        v-else
        data-test="formation-list"
        class="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-1.5"
      >
        <FormationTile
          v-for="tile in tiles"
          :key="tile.formation.formationId"
          :formation="tile.formation"
          :roster-formation="tile.rosterFormation"
          :selected="selectedId === tile.formation.formationId"
          :support-names="tile.supportNames"
          :independents="independents"
          :roster-independents="side.independents"
          @select="emit('select', tile.formation.formationId)"
        />
      </div>

      <FormationIndependentSection
        :side="side"
        :independents="props.independents"
        :formations="formations"
        @update-status="updateIndependentStatus"
        @update-steps="updateIndependentSteps"
        @assign="assignIndependent"
      />

      <FormationDeadPoolSection
        :side="side"
        :entries="deadPool"
        @restore="emit('restore-dead-pool-unit', $event)"
      />
    </div>
  </section>
</template>
