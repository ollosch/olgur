<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, Clock, Play, UserPlus } from '@lucide/vue'
import IndependentAssignmentDialog from '@/tools/formation-manager/components/IndependentAssignmentDialog.vue'
import UnitStepRow from '@/tools/formation-manager/components/UnitStepRow.vue'
import type {
  FormationIndependentState,
  FormationRosterIndependent,
  FormationRosterSide,
  FormationState,
  FormationUnitStatus,
} from '@/tools/formation-manager/types'

const props = defineProps<{
  side: FormationRosterSide
  independents: FormationIndependentState[]
  formations: FormationState[]
}>()

const emit = defineEmits<{
  'update-status': [unitId: string, status: FormationUnitStatus]
  'update-steps': [unitId: string, steps: number]
  assign: [unitId: string, formationId: string | null]
}>()

interface IndependentRow {
  state: FormationIndependentState
  roster: FormationRosterIndependent
  assignmentStatus: string
}

const assignmentOpen = ref(false)
const assignmentTargetId = ref<string | null>(null)
const collapsed = ref(false)

const formationNames = computed((): Map<string, string> => {
  const names = new Map<string, string>()
  for (const formation of props.side.formations) names.set(formation.id, formation.name)
  return names
})

const inPlayFormations = computed(() =>
  props.formations.flatMap((formation) => {
    const roster = props.side.formations.find((entry) => entry.id === formation.formationId)
    return roster ? [{ id: roster.id, name: roster.name }] : []
  }),
)

const rows = computed((): IndependentRow[] =>
  props.side.independents.flatMap((roster) => {
    const state = props.independents.find((independent) => independent.unitId === roster.id)
    if (!state) return []
    const targetName =
      state.assignedFormationId === null
        ? null
        : (formationNames.value.get(state.assignedFormationId) ?? state.assignedFormationId)
    return [
      {
        state,
        roster,
        assignmentStatus: targetName === null ? 'Unassigned' : `Assigned to ${targetName}`,
      },
    ]
  }),
)

const groups = computed(() => [
  {
    key: 'unassigned',
    label: 'Unassigned',
    rows: rows.value.filter((row) => row.state.assignedFormationId === null),
    emptyLabel: 'No unassigned independent units',
  },
  {
    key: 'assigned',
    label: 'Assigned',
    rows: rows.value.filter((row) => row.state.assignedFormationId !== null),
    emptyLabel: 'No assigned independent units',
  },
])

const assignmentTarget = computed(
  () => rows.value.find((row) => row.state.unitId === assignmentTargetId.value) ?? null,
)

const assignmentUnassignLocked = computed(() => {
  const target = assignmentTarget.value
  return target !== null && target.roster.supportOnly && target.state.status === 'in_play'
})

function isAssignable(row: IndependentRow): boolean {
  return row.state.status === 'in_play' && !row.roster.static
}

function openAssignment(row: IndependentRow): void {
  if (!isAssignable(row)) return
  assignmentTargetId.value = row.state.unitId
  assignmentOpen.value = true
}

function chooseAssignment(formationId: string | null): void {
  if (!assignmentTarget.value) return
  emit('assign', assignmentTarget.value.state.unitId, formationId)
  assignmentTargetId.value = null
}

function assignmentActionLabel(row: IndependentRow): string {
  return row.state.assignedFormationId === null ? 'Assign' : 'Reassign'
}

function assignmentActionAriaLabel(row: IndependentRow): string {
  const action = row.state.assignedFormationId === null ? 'Assign' : 'Reassign'
  return `${action} ${row.roster.name}`
}

function assignmentActionTitle(row: IndependentRow): string {
  if (row.state.status !== 'in_play') return 'Move into play to assign'
  if (row.roster.static) return 'Static units cannot be assigned to a formation'
  if (row.roster.supportOnly) {
    return `${assignmentActionAriaLabel(row)} (Support-only units must stay assigned while in play)`
  }
  return assignmentActionAriaLabel(row)
}
</script>

<template>
  <section
    data-test="independent-section"
    :data-side-id="side.id"
    class="mt-2 rounded border border-border/70 bg-card/40 px-2 py-1.5"
  >
    <button
      type="button"
      data-test="independent-collapse-toggle"
      class="flex min-h-6 w-full min-w-0 items-center gap-1 text-left"
      :aria-expanded="!collapsed"
      :aria-controls="`independent-section-body-${side.id}`"
      :aria-label="`${collapsed ? 'Expand' : 'Collapse'} Independent units`"
      :title="`${collapsed ? 'Expand' : 'Collapse'} Independent units`"
      @click="collapsed = !collapsed"
    >
      <ChevronRight v-if="collapsed" class="h-3 w-3 shrink-0 text-muted-foreground" />
      <ChevronDown v-else class="h-3 w-3 shrink-0 text-muted-foreground" />
      <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
        Independent units
      </span>
      <span class="ml-auto text-[9px] tabular-nums text-muted-foreground">
        {{ rows.length }}
      </span>
    </button>

    <div
      v-if="!collapsed"
      :id="`independent-section-body-${side.id}`"
      data-test="independent-section-body"
      class="mt-1.5 space-y-1.5"
    >
      <div
        v-for="group in groups"
        :key="group.key"
        data-test="independent-group"
        :data-group="group.key"
        class="rounded border border-border/60 bg-background/40 px-1.5 py-1"
      >
        <div class="flex items-center justify-between">
          <span class="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            {{ group.label }}
          </span>
          <span class="text-[9px] tabular-nums text-muted-foreground">
            {{ group.rows.length }}
          </span>
        </div>
        <div v-if="group.rows.length > 0" class="mt-1 space-y-1">
          <div
            v-for="row in group.rows"
            :key="row.roster.id"
            data-test="independent-unit-row"
            :data-unit-id="row.roster.id"
            :data-status="row.state.status"
            class="rounded border border-border/60 bg-card/60 px-1.5 py-1"
          >
            <UnitStepRow
              :unit-id="row.roster.id"
              :name="row.roster.name"
              :steps="row.state.steps"
              :starting-steps="row.roster.steps"
              @update-steps="emit('update-steps', row.roster.id, $event)"
            />
            <div class="mt-1 flex flex-wrap items-center gap-1">
              <span
                data-test="independent-unit-status"
                class="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-semibold"
                :class="
                  row.state.status === 'in_play'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-amber-500/15 text-amber-400'
                "
              >
                <Clock v-if="row.state.status === 'waiting'" class="h-2.5 w-2.5" />
                {{ row.state.status === 'in_play' ? 'In play' : 'Waiting' }}
              </span>
              <span
                data-test="independent-unit-assignment"
                class="text-[9px] font-medium"
                :class="group.key === 'assigned' ? 'text-foreground' : 'text-muted-foreground'"
              >
                {{ row.assignmentStatus }}
              </span>
              <div class="ml-auto flex items-center gap-1">
                <button
                  v-if="row.state.status === 'waiting'"
                  type="button"
                  data-test="independent-unit-move-into-play"
                  class="inline-flex h-7 items-center gap-1 rounded border border-primary/50 bg-primary/10 px-1.5 text-[9px] font-semibold text-primary transition-colors active:bg-primary/20"
                  :aria-label="`Move ${row.roster.name} into play`"
                  :title="`Move ${row.roster.name} into play`"
                  @click="emit('update-status', row.roster.id, 'in_play')"
                >
                  <Play class="h-3 w-3" />
                  Into play
                </button>
                <button
                  v-else
                  type="button"
                  data-test="independent-unit-move-to-waiting"
                  class="inline-flex h-7 items-center gap-1 rounded border border-border bg-secondary px-1.5 text-[9px] font-semibold text-muted-foreground transition-colors active:bg-muted"
                  :aria-label="`Move ${row.roster.name} to waiting`"
                  :title="`Move ${row.roster.name} to waiting`"
                  @click="emit('update-status', row.roster.id, 'waiting')"
                >
                  <Clock class="h-3 w-3" />
                  Waiting
                </button>
              </div>
            </div>
            <div class="mt-1 flex items-center gap-1">
              <button
                type="button"
                data-test="independent-unit-assign"
                class="inline-flex h-7 items-center gap-1 rounded border border-border bg-secondary px-1.5 text-[9px] font-semibold text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="!isAssignable(row)"
                :aria-label="assignmentActionAriaLabel(row)"
                :title="assignmentActionTitle(row)"
                @click="openAssignment(row)"
              >
                <UserPlus class="h-3 w-3" />
                {{ assignmentActionLabel(row) }}
              </button>
            </div>
          </div>
        </div>
        <p
          v-else
          :data-test="`independent-${group.key}-empty`"
          class="mt-0.5 text-[9px] text-muted-foreground"
        >
          {{ group.emptyLabel }}
        </p>
      </div>
    </div>

    <IndependentAssignmentDialog
      v-model:open="assignmentOpen"
      :unit-name="assignmentTarget?.roster.name ?? ''"
      :current-formation-id="assignmentTarget?.state.assignedFormationId ?? null"
      :formations="inPlayFormations"
      :unassign-locked="assignmentUnassignLocked"
      @select="chooseAssignment"
    />
  </section>
</template>
