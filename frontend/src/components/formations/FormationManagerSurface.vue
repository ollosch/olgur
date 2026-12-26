<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { Settings, Undo2 } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import AddFormationDialog from '@/components/formations/AddFormationDialog.vue'
import FormationDetail from '@/components/formations/FormationDetail.vue'
import FormationDisplaySettingsPopover from '@/components/formations/FormationDisplaySettingsPopover.vue'
import FormationSidePanel from '@/components/formations/FormationSidePanel.vue'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import {
  loadFormationDisplayPreferences,
  saveFormationDisplayPreferences,
  toggleFormationDisplayPreference,
  type FormationDisplayPreferenceKey,
  type FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'
import {
  findFormationState,
  supportCandidateUnitIds,
  supportUnitIdsInUse,
} from '@/lib/formationState'
import { findRosterFormation, sortByFormationName } from '@/lib/formationRoster'
import { useFormationManagerStore } from '@/stores/formationManager'
import type {
  FormationArtilleryDestination,
  FormationDeadPoolEntry,
  FormationIndependentState,
  FormationRoster,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationSupportCandidate,
  FormationUnitStatus,
} from '@/types/formation'

const props = defineProps<{
  roster: FormationRoster
  moduleId: string
  systemId?: string
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const store = useFormationManagerStore()
const addOpen = ref(false)
const addSideId = ref<string | null>(null)
const clearDoneOpen = ref(false)
const displayPreferences = ref<FormationDisplayPreferences>(loadFormationDisplayPreferences())
const displaySettingsOpen = ref(false)
const displaySettingsRoot = ref<HTMLElement | null>(null)

onClickOutside(displaySettingsRoot, () => {
  displaySettingsOpen.value = false
})

function toggleDisplayPreference(key: FormationDisplayPreferenceKey): void {
  const next = toggleFormationDisplayPreference(displayPreferences.value, key)
  displayPreferences.value = next
  saveFormationDisplayPreferences(next)
  if (key === 'done' && !next.done) clearDoneOpen.value = false
}

useModalShortcutGuard(() => clearDoneOpen.value)

watch(
  () => [props.moduleId, props.roster, props.systemId ?? '', props.open] as const,
  ([moduleId, roster, systemId, open]) => {
    store.ensureModuleState(moduleId, roster, systemId)
    if (open) void store.openModule(moduleId, roster, systemId)
  },
  { immediate: true },
)

const moduleState = computed(() => store.getModuleState(props.moduleId))
const document = computed(() => moduleState.value?.document ?? null)
const roster = computed(() => store.rosterFor(props.moduleId) ?? props.roster)
const selectedFormationId = computed(() => moduleState.value?.selectedFormationId ?? null)
const hasDoneFormations = computed(
  () =>
    document.value?.sides.some((side) => side.formations.some((formation) => formation.done)) ??
    false,
)

const saving = computed(() => moduleState.value?.saving ?? false)
const loading = computed(() => moduleState.value?.loading ?? false)
const error = computed(() => moduleState.value?.error ?? null)
const warning = computed(() => moduleState.value?.warning ?? null)
const saveDisabledReason = computed(() => store.saveDisabledReason(props.moduleId))

const statusLabel = computed((): string => {
  if (loading.value) return 'Loading saved state…'
  const status = store.statusFor(props.moduleId)
  switch (status) {
    case 'saved':
      return 'Saved'
    case 'saving':
      return 'Saving…'
    case 'error':
      return 'Error'
    default:
      return 'Unsaved changes'
  }
})

async function save(): Promise<void> {
  await store.saveModule(props.moduleId, roster.value)
}

function dismissWarning(): void {
  store.clearWarning(props.moduleId)
}

const selectedFormation = computed(() => {
  if (!selectedFormationId.value || !document.value) return null
  const rosterFound = findRosterFormation(roster.value, selectedFormationId.value)
  const stateFound = findFormationState(document.value, selectedFormationId.value)
  if (!rosterFound || !stateFound) return null
  return {
    side: rosterFound.side,
    rosterFormation: rosterFound.formation,
    formation: stateFound.formation,
  }
})

const selectedIndependentContext = computed((): {
  independents: FormationIndependentState[]
  rosterIndependents: FormationRosterIndependent[]
} => {
  const selected = selectedFormation.value
  if (!selected || !document.value) return { independents: [], rosterIndependents: [] }
  const sideState = document.value.sides.find((side) => side.id === selected.side.id)
  return {
    independents: sideState?.independents ?? [],
    rosterIndependents: selected.side.independents,
  }
})

const selectedSupportContext = computed((): {
  candidates: FormationSupportCandidate[]
  usedElsewhere: string[]
} => {
  const selected = selectedFormation.value
  if (!selected || !document.value) return { candidates: [], usedElsewhere: [] }
  const sideState = document.value.sides.find((side) => side.id === selected.side.id)
  if (!sideState) return { candidates: [], usedElsewhere: [] }
  const candidates = supportCandidateUnitIds(
    sideState,
    selected.formation,
    selected.side,
  ).flatMap((unitId): FormationSupportCandidate[] => {
    const intrinsicRoster = selected.rosterFormation.units.find((unit) => unit.id === unitId)
    const intrinsicState = selected.formation.units.find((unit) => unit.unitId === unitId)
    if (intrinsicRoster && intrinsicState) {
      return [
        {
          unitId,
          name: intrinsicRoster.name,
          source: 'intrinsic',
          steps: intrinsicState.steps,
          startingSteps: intrinsicRoster.steps,
          supportOnly: intrinsicRoster.supportOnly,
        },
      ]
    }
    const independentRoster = selected.side.independents.find((unit) => unit.id === unitId)
    const independentState = sideState.independents.find((unit) => unit.unitId === unitId)
    if (independentRoster && independentState) {
      return [
        {
          unitId,
          name: independentRoster.name,
          source: 'independent',
          steps: independentState.steps,
          startingSteps: independentRoster.steps,
          supportOnly: independentRoster.supportOnly,
        },
      ]
    }
    return []
  })
  return {
    candidates,
    usedElsewhere: supportUnitIdsInUse(
      document.value,
      selected.side.id,
      selected.formation.formationId,
    ),
  }
})

const selectedArtilleryContext = computed((): {
  unassignedArtilleryPoints: number
  destinations: FormationArtilleryDestination[]
} => {
  const selected = selectedFormation.value
  if (!selected || !document.value) {
    return { unassignedArtilleryPoints: 0, destinations: [] }
  }
  const sideState = document.value.sides.find((side) => side.id === selected.side.id)
  if (!sideState) return { unassignedArtilleryPoints: 0, destinations: [] }
  const destinations = sideState.formations.flatMap((formation) => {
    if (formation.formationId === selected.formation.formationId) return []
    const rosterFormation = selected.side.formations.find(
      (entry) => entry.id === formation.formationId,
    )
    return rosterFormation
      ? [
          {
            formationId: formation.formationId,
            name: rosterFormation.name,
            assignedArtilleryPoints: formation.assignedArtilleryPoints,
            intrinsicArtillery: rosterFormation.intrinsicArtillery,
          },
        ]
      : []
  })
  return {
    unassignedArtilleryPoints: sideState.unassignedArtilleryPoints,
    destinations,
  }
})

const panes = computed(() =>
  roster.value.sides.map((side) => {
    const sideState = document.value?.sides.find((entry) => entry.id === side.id)
    return {
      side,
      formations: sideState?.formations ?? [],
      folders: sideState?.folders ?? [],
      unassignedArtilleryPoints: sideState?.unassignedArtilleryPoints ?? 0,
      independents: sideState?.independents ?? [],
      showDetail:
        selectedFormation.value !== null && selectedFormation.value.side.id !== side.id,
    }
  }),
)

const boardStyle = computed(() => ({
  gridTemplateColumns: `repeat(${Math.max(roster.value.sides.length, 1)}, minmax(0, 1fr))`,
}))

const addSide = computed(() => roster.value.sides.find((side) => side.id === addSideId.value) ?? null)

const addableFormations = computed((): FormationRosterFormation[] => {
  if (!addSide.value) return []
  const inPlayIds = new Set(
    document.value?.sides
      .find((side) => side.id === addSide.value?.id)
      ?.formations.map((formation) => formation.formationId) ?? [],
  )
  return sortByFormationName(
    addSide.value.formations.filter((formation) => !inPlayIds.has(formation.id)),
    (formation) => formation.name,
  )
})

function availableCount(sideId: string): number {
  const side = roster.value.sides.find((entry) => entry.id === sideId)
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
  store.addFormation(props.moduleId, roster.value, formationId)
  addOpen.value = false
  addSideId.value = null
}

function removeFormation(formationId: string): void {
  store.removeFormation(props.moduleId, formationId)
}

function createFolder(sideId: string, name: string): void {
  store.createFolder(props.moduleId, sideId, name)
}

function renameFolder(sideId: string, folderName: string, newName: string): void {
  store.renameFolder(props.moduleId, sideId, folderName, newName)
}

function deleteFolder(sideId: string, folderName: string): void {
  store.deleteFolder(props.moduleId, sideId, folderName)
}

function setFormationFolder(formationId: string, folder: string | null): void {
  store.setFormationFolder(props.moduleId, formationId, folder)
}

function updateUnitSteps(unitId: string, steps: number): void {
  const selected = selectedFormation.value
  if (!selected) return
  store.setUnitSteps(
    props.moduleId,
    selected.formation.formationId,
    unitId,
    steps,
    selected.rosterFormation,
  )
}

function updateUnitStatus(unitId: string, status: FormationUnitStatus): void {
  const selected = selectedFormation.value
  if (!selected) return
  store.setUnitStatus(props.moduleId, selected.formation.formationId, unitId, status)
}

function updateSelectedIndependentSteps(unitId: string, steps: number): void {
  const selected = selectedFormation.value
  if (!selected) return
  const rosterIndependent = selected.side.independents.find((unit) => unit.id === unitId)
  if (!rosterIndependent) return
  store.setIndependentUnitSteps(
    props.moduleId,
    selected.side.id,
    unitId,
    steps,
    rosterIndependent,
  )
}

function updateIndependentStatus(
  sideId: string,
  unitId: string,
  status: FormationUnitStatus,
): void {
  store.setIndependentUnitStatus(props.moduleId, sideId, unitId, status)
}

function updateIndependentSteps(sideId: string, unitId: string, steps: number): void {
  const rosterSide = roster.value.sides.find((side) => side.id === sideId)
  const rosterIndependent = rosterSide?.independents.find((unit) => unit.id === unitId)
  if (!rosterIndependent) return
  store.setIndependentUnitSteps(
    props.moduleId,
    sideId,
    unitId,
    steps,
    rosterIndependent,
  )
}

function assignIndependent(sideId: string, unitId: string, formationId: string | null): void {
  if (formationId === null) {
    store.unassignIndependentUnit(props.moduleId, sideId, unitId)
    return
  }
  store.assignIndependentUnit(props.moduleId, sideId, unitId, formationId)
}

function restoreDeadPoolUnit(sideId: string, entry: FormationDeadPoolEntry): void {
  const rosterSide = roster.value.sides.find((side) => side.id === sideId)
  if (!rosterSide) return
  if (entry.source === 'intrinsic') {
    if (entry.formationId === null) return
    const rosterFormation = rosterSide.formations.find(
      (formation) => formation.id === entry.formationId,
    )
    if (!rosterFormation) return
    store.adjustUnitSteps(
      props.moduleId,
      entry.formationId,
      entry.unitId,
      1,
      rosterFormation,
    )
    return
  }
  const rosterIndependent = rosterSide.independents.find((unit) => unit.id === entry.unitId)
  if (!rosterIndependent) return
  store.adjustIndependentUnitSteps(
    props.moduleId,
    sideId,
    entry.unitId,
    1,
    rosterIndependent,
  )
}

function confirmClearDone(): void {
  store.clearDone(props.moduleId)
  clearDoneOpen.value = false
}
</script>

<template>
  <ToolSurface
    tool="formation-manager"
    :open="props.open"
    :title="roster.name"
    @close="emit('close')"
  >
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        data-test="formation-manager-status-bar"
        class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/70 bg-card/40 px-2.5 py-1.5"
      >
        <span
          data-test="formation-manager-save-status"
          role="status"
          aria-live="polite"
          class="text-[11px] font-semibold text-foreground"
        >
          {{ statusLabel }}
        </span>
        <span
          v-if="saveDisabledReason"
          data-test="formation-manager-save-disabled-reason"
          class="text-[10px] text-muted-foreground"
        >
          {{ saveDisabledReason }}
        </span>
        <div ref="displaySettingsRoot" class="relative ml-auto flex shrink-0 items-center">
          <button
            type="button"
            data-test="formation-display-settings-trigger"
            class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border bg-secondary px-2 text-muted-foreground transition-colors active:bg-muted"
            :class="displaySettingsOpen ? 'bg-muted text-foreground' : ''"
            aria-label="Formation Manager display settings"
            aria-haspopup="dialog"
            :aria-expanded="displaySettingsOpen"
            title="Formation Manager display settings"
            @click="displaySettingsOpen = !displaySettingsOpen"
          >
            <Settings class="h-3.5 w-3.5" />
          </button>
          <FormationDisplaySettingsPopover
            v-if="displaySettingsOpen"
            :preferences="displayPreferences"
            @toggle="toggleDisplayPreference"
          />
        </div>
        <button
          v-if="displayPreferences.done"
          type="button"
          data-test="formation-manager-clear-done"
          class="inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded border border-border bg-secondary px-2 text-[11px] font-semibold text-muted-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!hasDoneFormations"
          aria-label="Clear Done"
          title="Clear all Done markers"
          @click="clearDoneOpen = true"
        >
          <Undo2 class="h-3.5 w-3.5" />
          Clear Done
        </button>
        <button
          type="button"
          data-test="formation-manager-save-button"
          class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-primary/60 bg-primary/15 px-2.5 text-[11px] font-semibold text-primary transition-colors active:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="saveDisabledReason !== null || saving"
          :title="saveDisabledReason ?? 'Save formation state'"
          @click="save"
        >
          Save
        </button>
      </div>

      <div
        v-if="error"
        data-test="formation-manager-error"
        role="alert"
        class="shrink-0 border-b border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive"
      >
        {{ error }}
      </div>

      <div
        v-if="warning"
        data-test="formation-manager-warning"
        role="alert"
        class="flex shrink-0 items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-400"
      >
        <span class="min-w-0 flex-1">{{ warning }}</span>
        <button
          type="button"
          data-test="formation-manager-dismiss-warning"
          class="shrink-0 rounded border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-semibold active:bg-amber-500/20"
          aria-label="Dismiss warning"
          @click="dismissWarning"
        >
          Dismiss
        </button>
      </div>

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
            :independents="selectedIndependentContext.independents"
            :roster-independents="selectedIndependentContext.rosterIndependents"
            :unassigned-artillery-points="selectedArtilleryContext.unassignedArtilleryPoints"
            :artillery-destinations="selectedArtilleryContext.destinations"
            :support-candidates="selectedSupportContext.candidates"
            :support-used-elsewhere="selectedSupportContext.usedElsewhere"
            :display="displayPreferences"
            @close="clearSelection"
            @remove="removeFormation(selectedFormation.formation.formationId)"
            @update-fatigue="
              store.setFormationFatigue(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @update-prepared-defense="
              store.setFormationPreparedDefense(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @update-msr="
              store.setFormationMsrBlockedLevel(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @update-done="
              store.setFormationDone(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @assign-artillery="
              store.assignArtilleryPoint(props.moduleId, selectedFormation.formation.formationId)
            "
            @unassign-artillery="
              store.unassignArtilleryPoint(props.moduleId, selectedFormation.formation.formationId)
            "
            @move-artillery="
              store.moveArtilleryPoint(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @update-unit-steps="updateUnitSteps"
            @update-independent-steps="updateSelectedIndependentSteps"
            @unassign-independent="
              store.unassignIndependentUnit(
                props.moduleId,
                selectedFormation.side.id,
                $event,
              )
            "
            @update-unit-status="updateUnitStatus"
            @toggle-support="
              store.toggleFormationSupport(
                props.moduleId,
                selectedFormation.formation.formationId,
                $event,
              )
            "
            @clear-support="
              store.clearFormationSupport(props.moduleId, selectedFormation.formation.formationId)
            "
          />
          <FormationSidePanel
            v-else
            :side="pane.side"
            :formations="pane.formations"
            :folders="pane.folders"
            :unassigned-artillery-points="pane.unassignedArtilleryPoints"
            :independents="pane.independents"
            :selected-id="selectedFormationId"
            :available-count="availableCount(pane.side.id)"
            :display="displayPreferences"
            @select="selectFormation"
            @add="openAdd(pane.side.id)"
            @create-folder="(name) => createFolder(pane.side.id, name)"
            @rename-folder="
              (folderName, newName) => renameFolder(pane.side.id, folderName, newName)
            "
            @delete-folder="(folderName) => deleteFolder(pane.side.id, folderName)"
            @set-formation-folder="setFormationFolder"
            @adjust-artillery-pool="
              (delta) =>
                store.adjustSideUnassignedArtilleryPoints(props.moduleId, pane.side.id, delta)
            "
            @update-independent-status="
              (unitId, status) => updateIndependentStatus(pane.side.id, unitId, status)
            "
            @update-independent-steps="
              (unitId, steps) => updateIndependentSteps(pane.side.id, unitId, steps)
            "
            @assign-independent="
              (unitId, formationId) => assignIndependent(pane.side.id, unitId, formationId)
            "
            @restore-dead-pool-unit="
              (entry) => restoreDeadPoolUnit(pane.side.id, entry)
            "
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

    <Dialog
      v-if="displayPreferences.done && clearDoneOpen"
      :open="true"
      @update:open="clearDoneOpen = $event"
    >
      <DialogContent data-test="clear-done-dialog" class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Clear all Done markers?</DialogTitle>
          <DialogDescription>
            Every formation in this scenario will be marked as not done.
          </DialogDescription>
        </DialogHeader>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            data-test="clear-done-cancel"
            class="inline-flex h-8 items-center rounded border border-border bg-secondary px-3 text-xs font-semibold text-muted-foreground transition-colors active:bg-muted"
            aria-label="Cancel Clear Done"
            @click="clearDoneOpen = false"
          >
            Cancel
          </button>
          <button
            type="button"
            data-test="clear-done-confirm"
            class="inline-flex h-8 items-center rounded border border-primary/60 bg-primary/15 px-3 text-xs font-semibold text-primary transition-colors active:bg-primary/25"
            aria-label="Confirm Clear Done"
            @click="confirmClearDone"
          >
            Clear Done
          </button>
        </div>
      </DialogContent>
    </Dialog>
  </ToolSurface>
</template>
