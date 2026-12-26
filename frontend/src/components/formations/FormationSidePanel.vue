<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ChevronDown,
  ChevronRight,
  Crosshair,
  FolderPlus,
  Minus,
  Pencil,
  Plus,
  Swords,
  Trash2,
} from '@lucide/vue'
import FolderAssignmentDialog from '@/components/formations/FolderAssignmentDialog.vue'
import FolderNameDialog from '@/components/formations/FolderNameDialog.vue'
import FormationDeadPoolSection from '@/components/formations/FormationDeadPoolSection.vue'
import FormationIndependentSection from '@/components/formations/FormationIndependentSection.vue'
import FormationTile from '@/components/formations/FormationTile.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  deriveDeadPoolForSide,
  formationFolderSummary,
  formationUnitCount,
  formationsInFolder,
  sumFormationStepTotals,
} from '@/lib/formationState'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import {
  loadCollapsedFormationFolders,
  saveCollapsedFormationFolders,
  type CollapsedFormationFolders,
} from '@/lib/formationFolderCollapse'
import {
  defaultFormationDisplayPreferences,
  type FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'
import { sortByFormationName } from '@/lib/formationRoster'
import type {
  FormationDeadPoolEntry,
  FormationFolderSummary,
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterSide,
  FormationSideState,
  FormationState,
  FormationUnitStatus,
} from '@/types/formation'

interface FormationTileView {
  formation: FormationState
  rosterFormation: FormationRosterFormation
  supportNames: string[]
}

interface FormationFolderView {
  folder: string | null
  label: string
  summary: FormationFolderSummary
  tiles: FormationTileView[]
}

const props = withDefaults(
  defineProps<{
    side: FormationRosterSide
    formations: FormationState[]
    folders?: string[]
    unassignedArtilleryPoints?: number
    independents?: FormationIndependentState[]
    selectedId: string | null
    availableCount: number
    display?: FormationDisplayPreferences
  }>(),
  {
    folders: () => [],
    unassignedArtilleryPoints: 0,
    independents: () => [],
    display: () => defaultFormationDisplayPreferences(),
  },
)

const emit = defineEmits<{
  select: [formationId: string]
  add: []
  'create-folder': [name: string]
  'rename-folder': [folderName: string, newName: string]
  'delete-folder': [folderName: string]
  'set-formation-folder': [formationId: string, folder: string | null]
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

const sideState = computed((): FormationSideState => {
  const knownFolders = new Set(props.folders)
  return {
    id: props.side.id,
    unassignedArtilleryPoints: props.unassignedArtilleryPoints,
    folders: [...props.folders],
    formations: props.formations.map((formation) =>
      formation.folder !== null && !knownFolders.has(formation.folder)
        ? { ...formation, folder: null }
        : formation,
    ),
    independents: props.independents,
  }
})

function makeTileView(formation: FormationState): FormationTileView | null {
  const rosterFormation = rosterById.value.get(formation.formationId)
  if (!rosterFormation) return null
  const supportNames = formation.supportUnitIds.map(
    (unitId) => rosterUnitNames.value.get(unitId) ?? unitId,
  )
  return { formation, rosterFormation, supportNames }
}

const tiles = computed(() =>
  sortByFormationName(
    sideState.value.formations.flatMap((formation) => {
      const tile = makeTileView(formation)
      return tile ? [tile] : []
    }),
    (tile) => tile.rosterFormation.name,
  ),
)

const folderViews = computed((): FormationFolderView[] => {
  const entries = [
    ...props.folders.map((folder) => ({ folder, label: folder })),
    { folder: null, label: 'Unfiled' },
  ]
  return entries.map(({ folder, label }) => ({
    folder,
    label,
    summary: formationFolderSummary(props.side, sideState.value, folder),
    tiles: sortByFormationName(
      formationsInFolder(sideState.value, folder).flatMap((formation) => {
        const tile = makeTileView(formation)
        return tile ? [tile] : []
      }),
      (tile) => tile.rosterFormation.name,
    ),
  }))
})

const showEmptyState = computed(() => tiles.value.length === 0 && props.folders.length === 0)

const collapsedFolders = ref<CollapsedFormationFolders>(
  loadCollapsedFormationFolders(props.side.id),
)

watch(
  () => props.side.id,
  (sideId) => {
    collapsedFolders.value = loadCollapsedFormationFolders(sideId)
  },
)

function isFolderCollapsed(folder: string | null): boolean {
  return folder === null
    ? collapsedFolders.value.unfiled
    : collapsedFolders.value.folders.includes(folder)
}

function toggleFolder(folder: string | null): void {
  const next: CollapsedFormationFolders =
    folder === null
      ? { ...collapsedFolders.value, unfiled: !collapsedFolders.value.unfiled }
      : {
          ...collapsedFolders.value,
          folders: collapsedFolders.value.folders.includes(folder)
            ? collapsedFolders.value.folders.filter((name) => name !== folder)
            : [...collapsedFolders.value.folders, folder],
        }
  collapsedFolders.value = next
  saveCollapsedFormationFolders(props.side.id, next)
}

function folderBodyId(index: number): string {
  return `formation-folder-body-${props.side.id}-${index}`
}

function folderToggleLabel(folderView: FormationFolderView): string {
  return `${isFolderCollapsed(folderView.folder) ? 'Expand' : 'Collapse'} ${folderView.label} folder`
}

const folderNameDialogOpen = ref(false)
const folderNameDialogMode = ref<'create' | 'rename'>('create')
const folderNameDialogTarget = ref<string | null>(null)

function openCreateFolder(): void {
  folderNameDialogMode.value = 'create'
  folderNameDialogTarget.value = null
  folderNameDialogOpen.value = true
}

function openRenameFolder(folderName: string): void {
  folderNameDialogMode.value = 'rename'
  folderNameDialogTarget.value = folderName
  folderNameDialogOpen.value = true
}

function submitFolderName(name: string): void {
  if (folderNameDialogMode.value === 'create') {
    emit('create-folder', name)
  } else if (folderNameDialogTarget.value !== null) {
    emit('rename-folder', folderNameDialogTarget.value, name)
  }
  folderNameDialogOpen.value = false
  folderNameDialogTarget.value = null
}

const folderDeleteTarget = ref<string | null>(null)
const folderDeleteTargetView = computed(
  () =>
    folderDeleteTarget.value === null
      ? null
      : (folderViews.value.find((folderView) => folderView.folder === folderDeleteTarget.value) ??
        null),
)

useModalShortcutGuard(() => folderDeleteTargetView.value !== null)

const folderDeleteDescription = computed(() => {
  const folderView = folderDeleteTargetView.value
  if (!folderView) return ''
  const count = folderView.summary.formationCount
  if (count === 0) return 'This empty folder will be removed.'
  return `${count} formation${count === 1 ? '' : 's'} will move to Unfiled.`
})

function openDeleteFolder(folderName: string): void {
  folderDeleteTarget.value = folderName
}

function cancelDeleteFolder(): void {
  folderDeleteTarget.value = null
}

function confirmDeleteFolder(): void {
  const folderName = folderDeleteTarget.value
  folderDeleteTarget.value = null
  if (folderName !== null) emit('delete-folder', folderName)
}

function handleDeleteDialogOpen(open: boolean): void {
  if (!open) cancelDeleteFolder()
}

const folderAssignmentTargetId = ref<string | null>(null)
const folderAssignmentTarget = computed(() => {
  if (folderAssignmentTargetId.value === null) return null
  const formation = sideState.value.formations.find(
    (entry) => entry.formationId === folderAssignmentTargetId.value,
  )
  const rosterFormation = formation
    ? rosterById.value.get(formation.formationId)
    : undefined
  return formation && rosterFormation
    ? {
        formationId: formation.formationId,
        name: rosterFormation.name,
        currentFolder: formation.folder,
      }
    : null
})

function openFolderAssignment(formationId: string): void {
  folderAssignmentTargetId.value = formationId
}

function closeFolderAssignment(): void {
  folderAssignmentTargetId.value = null
}

function handleFolderAssignmentOpen(open: boolean): void {
  if (!open) closeFolderAssignment()
}

function chooseFolder(folder: string | null): void {
  const target = folderAssignmentTarget.value
  folderAssignmentTargetId.value = null
  if (target) emit('set-formation-folder', target.formationId, folder)
}

const totals = computed(() =>
  sumFormationStepTotals(tiles.value, props.independents, props.side.independents),
)

const unitCount = computed(() =>
  tiles.value.reduce(
    (sum, tile) => sum + formationUnitCount(tile.formation, props.independents),
    0,
  ),
)

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

const sideTotalsText = computed(
  () =>
    `${tiles.value.length} fm · ${unitCount.value} u · ${totals.value.av.steps}/${totals.value.av.startingSteps} AV · ${totals.value.nonAv.steps}/${totals.value.nonAv.startingSteps}`,
)

const sideTotalsLabel = computed(
  () =>
    `${pluralize(tiles.value.length, 'formation', 'formations')}, ${pluralize(unitCount.value, 'unit', 'units')}, AV ${totals.value.av.steps} of ${totals.value.av.startingSteps} steps, Non-AV ${totals.value.nonAv.steps} of ${totals.value.nonAv.startingSteps} steps`,
)

function folderSummaryText(summary: FormationFolderSummary): string {
  return `${summary.formationCount} fm · ${pluralize(summary.unitCount, 'unit', 'units')}`
}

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
      data-test="formation-side-header"
      class="@container/side-header shrink-0 border-b border-t-2 border-border/70 bg-gradient-to-b from-card/60 to-card/30 px-2.5 py-1.5"
      :class="borderClass"
    >
      <div class="flex items-center gap-2">
        <span class="text-[11px] font-bold uppercase tracking-[0.14em]" :class="accentClass">
          {{ side.name }}
        </span>
        <span
          data-test="formation-side-totals"
          class="hidden text-[10px] font-semibold tabular-nums text-muted-foreground @min-[220px]/side-header:inline"
          :title="sideTotalsLabel"
          :aria-label="sideTotalsLabel"
        >
          {{ sideTotalsText }}
        </span>
        <div class="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-test="create-folder-button"
            :data-side-id="side.id"
            class="inline-flex h-7 shrink-0 items-center justify-center rounded border border-border/80 bg-secondary px-2 text-[10px] font-semibold text-muted-foreground transition-colors active:bg-muted"
            :aria-label="`Create ${side.name} folder`"
            title="Create folder"
            @click="openCreateFolder"
          >
            <FolderPlus class="h-3 w-3" />
          </button>
          <button
            type="button"
            data-test="add-formation-button"
            :data-side-id="side.id"
            class="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-border/80 bg-secondary px-2 text-[10px] font-semibold text-muted-foreground transition-colors active:bg-muted disabled:opacity-40"
            :disabled="availableCount === 0"
            :aria-label="`Add ${side.name} formations`"
            @click="emit('add')"
          >
            <Plus class="h-3 w-3" />
            {{ availableCount }}
          </button>
        </div>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
      <div
        v-if="display.artillery"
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
        v-if="showEmptyState"
        data-test="formation-side-empty"
        class="rounded-md border border-dashed border-border/70 px-3 py-6 text-center"
      >
        <Swords class="mx-auto h-6 w-6 text-muted-foreground/40" />
        <p class="mt-1.5 text-xs font-semibold text-foreground">No formations in play</p>
        <p class="mt-0.5 text-[10px] text-muted-foreground">
          Add {{ side.name }} formations from the roster.
        </p>
      </div>

      <div v-else data-test="formation-folder-sections" class="space-y-1.5">
        <section
          v-for="(folderView, folderIndex) in folderViews"
          :key="folderView.folder ?? '__unfiled__'"
          data-test="formation-folder-section"
          :data-folder="folderView.folder ?? ''"
          :data-folder-kind="folderView.folder === null ? 'unfiled' : 'folder'"
          class="rounded border border-border/60 bg-background/30"
        >
          <div
            data-test="folder-header"
            class="@container/folder-header flex min-h-7 items-center gap-1 border-b border-border/50 px-1.5 py-1"
          >
            <button
              type="button"
              data-test="folder-collapse-toggle"
              class="flex min-h-6 min-w-0 flex-1 items-center gap-1 text-left"
              :aria-expanded="!isFolderCollapsed(folderView.folder)"
              :aria-controls="folderBodyId(folderIndex)"
              :aria-label="folderToggleLabel(folderView)"
              :title="folderToggleLabel(folderView)"
              @click="toggleFolder(folderView.folder)"
            >
              <ChevronDown
                v-if="!isFolderCollapsed(folderView.folder)"
                class="h-3 w-3 shrink-0 text-muted-foreground"
              />
              <ChevronRight v-else class="h-3 w-3 shrink-0 text-muted-foreground" />
              <span
                data-test="folder-name"
                class="shrink-0 truncate text-[10px] font-bold uppercase tracking-wide text-foreground"
              >
                {{ folderView.label }}
              </span>
              <span
                data-test="folder-summary"
                class="hidden min-w-0 flex-1 truncate text-[9px] font-semibold tabular-nums text-muted-foreground @min-[220px]/folder-header:inline"
              >
                {{ folderSummaryText(folderView.summary) }}
              </span>
            </button>
            <template v-if="folderView.folder !== null">
              <button
                type="button"
                data-test="folder-rename-button"
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
                :aria-label="`Rename ${folderView.label} folder`"
                :title="`Rename ${folderView.label} folder`"
                @click="openRenameFolder(folderView.folder)"
              >
                <Pencil class="h-3 w-3" />
              </button>
              <button
                type="button"
                data-test="folder-delete-button"
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
                :aria-label="`Delete ${folderView.label} folder`"
                :title="`Delete ${folderView.label} folder`"
                @click="openDeleteFolder(folderView.folder)"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </template>
          </div>
          <div v-if="!isFolderCollapsed(folderView.folder)" :id="folderBodyId(folderIndex)" class="px-1.5 py-1.5">
            <p
              v-if="folderView.tiles.length === 0"
              data-test="folder-empty"
              class="px-1 py-1 text-[9px] text-muted-foreground"
            >
              No formations in this folder
            </p>
            <div
              v-else
              data-test="formation-list"
              class="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-1.5"
            >
              <FormationTile
                v-for="tile in folderView.tiles"
                :key="tile.formation.formationId"
                :formation="tile.formation"
                :roster-formation="tile.rosterFormation"
                :selected="selectedId === tile.formation.formationId"
                :support-names="tile.supportNames"
                :independents="independents"
                :roster-independents="side.independents"
                :display="display"
                @select="emit('select', tile.formation.formationId)"
                @assign-folder="openFolderAssignment(tile.formation.formationId)"
              />
            </div>
          </div>
        </section>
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
        @select="emit('select', $event)"
        @restore="emit('restore-dead-pool-unit', $event)"
      />
    </div>

    <FolderAssignmentDialog
      :open="folderAssignmentTarget !== null"
      :side-name="side.name"
      :formation-name="folderAssignmentTarget?.name ?? ''"
      :current-folder="folderAssignmentTarget?.currentFolder ?? null"
      :folders="folders"
      @update:open="handleFolderAssignmentOpen"
      @select="chooseFolder"
    />

    <FolderNameDialog
      :open="folderNameDialogOpen"
      :mode="folderNameDialogMode"
      :side-name="side.name"
      :existing-folders="folders"
      :initial-name="folderNameDialogTarget ?? ''"
      @update:open="folderNameDialogOpen = $event"
      @submit="submitFolderName"
    />

    <Dialog
      v-if="folderDeleteTargetView"
      :open="true"
      @update:open="handleDeleteDialogOpen"
    >
      <DialogContent data-test="folder-delete-dialog" class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete folder “{{ folderDeleteTargetView.folder }}”?</DialogTitle>
          <DialogDescription>{{ folderDeleteDescription }}</DialogDescription>
        </DialogHeader>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            data-test="folder-delete-cancel"
            class="inline-flex h-8 items-center rounded border border-border bg-secondary px-3 text-xs font-semibold text-muted-foreground transition-colors active:bg-muted"
            aria-label="Cancel delete folder"
            title="Cancel"
            @click="cancelDeleteFolder"
          >
            Cancel
          </button>
          <button
            type="button"
            data-test="folder-delete-confirm"
            class="inline-flex h-8 items-center rounded border border-red-500/50 bg-red-500/15 px-3 text-xs font-semibold text-red-400 transition-colors active:bg-red-500/25"
            :aria-label="`Delete ${folderDeleteTargetView.label} folder`"
            :title="`Delete ${folderDeleteTargetView.label} folder`"
            @click="confirmDeleteFolder"
          >
            Delete
          </button>
        </div>
      </DialogContent>
    </Dialog>
  </section>
</template>
