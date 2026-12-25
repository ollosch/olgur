<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import AddFormationDialog from '@/components/formations/AddFormationDialog.vue'
import FormationDetail from '@/components/formations/FormationDetail.vue'
import FormationSidePanel from '@/components/formations/FormationSidePanel.vue'
import { findFormationState } from '@/lib/formationState'
import { findRosterFormation } from '@/lib/formationRoster'
import { useFormationManagerStore } from '@/stores/formationManager'
import type { FormationRoster, FormationRosterFormation } from '@/types/formation'

const props = defineProps<{
  roster: FormationRoster
  moduleId: string
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const store = useFormationManagerStore()
const addOpen = ref(false)
const addSideId = ref<string | null>(null)

watch(
  () => [props.moduleId, props.roster] as const,
  () => {
    store.ensureModuleState(props.moduleId, props.roster)
  },
  { immediate: true },
)

const moduleState = computed(() => store.getModuleState(props.moduleId))
const document = computed(() => moduleState.value?.document ?? null)
const selectedFormationId = computed(() => moduleState.value?.selectedFormationId ?? null)

const selectedFormation = computed(() => {
  if (!selectedFormationId.value || !document.value) return null
  const rosterFound = findRosterFormation(props.roster, selectedFormationId.value)
  const stateFound = findFormationState(document.value, selectedFormationId.value)
  if (!rosterFound || !stateFound) return null
  return {
    side: rosterFound.side,
    rosterFormation: rosterFound.formation,
    formation: stateFound.formation,
  }
})

const panes = computed(() =>
  props.roster.sides.map((side) => ({
    side,
    formations: document.value?.sides.find((sideState) => sideState.id === side.id)?.formations ?? [],
    showDetail:
      selectedFormation.value !== null && selectedFormation.value.side.id !== side.id,
  })),
)

const boardStyle = computed(() => ({
  gridTemplateColumns: `repeat(${Math.max(props.roster.sides.length, 1)}, minmax(0, 1fr))`,
}))

const addSide = computed(() => props.roster.sides.find((side) => side.id === addSideId.value) ?? null)

const addableFormations = computed((): FormationRosterFormation[] => {
  if (!addSide.value) return []
  const inPlayIds = new Set(
    document.value?.sides
      .find((side) => side.id === addSide.value?.id)
      ?.formations.map((formation) => formation.formationId) ?? [],
  )
  return addSide.value.formations.filter((formation) => !inPlayIds.has(formation.id))
})

function availableCount(sideId: string): number {
  const side = props.roster.sides.find((entry) => entry.id === sideId)
  if (!side) return 0
  const inPlayIds = new Set(
    document.value?.sides
      .find((entry) => entry.id === sideId)
      ?.formations.map((formation) => formation.formationId) ?? [],
  )
  return side.formations.filter((formation) => !inPlayIds.has(formation.id)).length
}

function openAdd(sideId: string): void {
  addSideId.value = sideId
  addOpen.value = true
}

function selectFormation(formationId: string): void {
  store.selectFormation(props.moduleId, formationId)
}

function clearSelection(): void {
  store.clearSelectedFormation(props.moduleId)
}

function addFormation(formationId: string): void {
  store.addFormation(props.moduleId, props.roster, formationId)
  addOpen.value = false
  addSideId.value = null
}

function removeFormation(formationId: string): void {
  store.removeFormation(props.moduleId, formationId)
}
</script>

<template>
  <ToolSurface
    tool="formation-manager"
    :open="props.open"
    :title="props.roster.name"
    @close="emit('close')"
  >
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        data-test="formation-manager-board"
        class="grid min-h-0 flex-1 divide-x divide-border/70"
        :style="boardStyle"
      >
        <div
          v-for="pane in panes"
          :key="pane.side.id"
          data-test="formation-side-pane"
          :data-side-id="pane.side.id"
          class="flex min-h-0 min-w-0 flex-col"
        >
          <FormationDetail
            v-if="pane.showDetail && selectedFormation"
            :key="selectedFormation.formation.formationId"
            :formation="selectedFormation.formation"
            :roster-formation="selectedFormation.rosterFormation"
            @close="clearSelection"
            @remove="removeFormation(selectedFormation.formation.formationId)"
          />
          <FormationSidePanel
            v-else
            :side="pane.side"
            :formations="pane.formations"
            :selected-id="selectedFormationId"
            :available-count="availableCount(pane.side.id)"
            @select="selectFormation"
            @add="openAdd(pane.side.id)"
          />
        </div>
      </div>
    </div>

    <AddFormationDialog
      :open="addOpen"
      :side-name="addSide?.name ?? ''"
      :formations="addableFormations"
      @update:open="addOpen = $event"
      @select="addFormation"
    />
  </ToolSurface>
</template>
