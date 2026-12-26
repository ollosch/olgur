<script setup lang="ts">
import { computed } from 'vue'
import { Check, Crosshair, Folder, FolderInput, Link2, ShieldCheck } from '@lucide/vue'
import FormationStepLines from '@/components/formations/FormationStepLines.vue'
import {
  defaultFormationDisplayPreferences,
  type FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'
import {
  formationMsrFullLabel,
  formationMsrShortLabel,
} from '@/lib/formationMarkers'
import { formationStepSegments, formationStepTotals, formationUsableArtilleryPoints } from '@/lib/formationState'
import type {
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationState,
} from '@/types/formation'

const props = withDefaults(
  defineProps<{
    formation: FormationState
    rosterFormation: FormationRosterFormation
    selected: boolean
    folder?: string | null
    supportNames?: string[]
    independents?: FormationIndependentState[]
    rosterIndependents?: FormationRosterIndependent[]
    display?: FormationDisplayPreferences
  }>(),
  {
    folder: null,
    supportNames: () => [],
    independents: () => [],
    rosterIndependents: () => [],
    display: () => defaultFormationDisplayPreferences(),
  },
)

const emit = defineEmits<{
  select: []
  'assign-folder': []
}>()

const totals = computed(() =>
  formationStepTotals(
    props.formation,
    props.rosterFormation,
    props.independents,
    props.rosterIndependents,
  ),
)
const isSpent = computed(() => totals.value.steps === 0)
const stepSegments = computed(() =>
  formationStepSegments(
    props.formation,
    props.rosterFormation,
    props.independents,
    props.rosterIndependents,
  ),
)

const usableArtillery = computed(() =>
  formationUsableArtilleryPoints(props.formation, props.rosterFormation),
)

const doneVisible = computed(() => props.display.done && props.formation.done)

const fatigueLabel = computed(() =>
  props.formation.fatigue === 'fresh' ? 'Fresh' : `Fat-${props.formation.fatigue}`,
)

const msrLabel = computed(() => formationMsrShortLabel(props.formation.msrBlockedLevel))
const msrFullLabel = computed(() => formationMsrFullLabel(props.formation.msrBlockedLevel))

const supportCount = computed(() =>
  props.supportNames.length > 0
    ? props.supportNames.length
    : props.formation.supportUnitIds.length,
)

const supportTitle = computed(() =>
  props.supportNames.length > 0
    ? `Support: ${props.supportNames.join(', ')}`
    : `${supportCount.value} support units`,
)
</script>

<template>
  <div
    data-test="formation-tile"
    :data-formation-id="formation.formationId"
    :data-done="formation.done ? 'true' : 'false'"
    class="overflow-hidden rounded border shadow-sm transition-colors"
    :class="[
      selected
        ? 'border-primary/70 bg-primary/10 ring-1 ring-primary/30'
        : doneVisible
          ? 'border-transparent bg-card/60'
          : isSpent
            ? 'border-red-500/40 bg-card/60'
            : 'border-muted-foreground/70 bg-card/60',
      doneVisible ? 'brightness-75' : '',
    ]"
  >
    <span
      data-test="formation-tile-colour"
      :data-colour="rosterFormation.color"
      class="block h-1 w-full shrink-0"
      :style="{ backgroundColor: rosterFormation.color }"
      role="img"
      :aria-label="`Formation colour ${rosterFormation.color}`"
      :title="`Formation colour ${rosterFormation.color}`"
    />
    <button
      type="button"
      data-test="formation-tile-select"
      class="flex min-h-[64px] w-full flex-col justify-between gap-1 px-2.5 py-2 text-left"
      :aria-pressed="selected"
      :title="rosterFormation.name"
      @click="emit('select')"
    >
      <span class="line-clamp-2 text-[12px] font-semibold leading-tight text-foreground">
        {{ rosterFormation.name }}
      </span>

      <span class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold tabular-nums text-foreground">
          {{ totals.steps }}
          <span class="font-normal text-muted-foreground">/ {{ totals.startingSteps }}</span>
        </span>
        <span
          v-if="isSpent"
          class="shrink-0 rounded bg-red-500/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-400"
        >
          No steps
        </span>
      </span>

      <FormationStepLines
        data-test="formation-tile-step-bar"
        :totals="totals"
        :segments="stepSegments"
      />

      <span class="flex min-h-3.5 flex-wrap items-center gap-1 overflow-hidden">
        <span
          v-if="display.fatigue"
          data-test="formation-tile-fatigue"
          class="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold"
          :class="
            formation.fatigue === 'fresh'
              ? 'bg-emerald-500/15 text-emerald-400'
              : 'bg-amber-500/15 text-amber-400'
          "
        >
          {{ fatigueLabel }}
        </span>
        <span
          v-if="display.preparedDefense && formation.preparedDefense"
          data-test="formation-tile-prepared-defense"
          class="inline-flex items-center gap-0.5 rounded bg-primary/15 px-1 py-0.5 text-[9px] font-semibold text-primary"
        >
          <ShieldCheck class="h-2.5 w-2.5" />
          PD
        </span>
        <span
          v-if="display.artillery && usableArtillery > 0"
          data-test="formation-tile-artillery"
          class="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-400"
          :title="`Intrinsic ${rosterFormation.intrinsicArtillery} + assigned ${formation.assignedArtilleryPoints} = ${usableArtillery} usable`"
          :aria-label="`Artillery ${usableArtillery}: intrinsic ${rosterFormation.intrinsicArtillery} plus assigned ${formation.assignedArtilleryPoints}`"
        >
          <Crosshair class="h-2.5 w-2.5" />
          <span data-test="formation-tile-artillery-total">{{ usableArtillery }}</span>
          <span data-test="formation-tile-artillery-split" class="font-normal opacity-80">{{ rosterFormation.intrinsicArtillery }}+{{ formation.assignedArtilleryPoints }}</span>
        </span>
        <span
          v-if="display.msr"
          data-test="formation-tile-msr"
          :data-msr-level="formation.msrBlockedLevel"
          class="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold"
          :class="
            formation.msrBlockedLevel === 0
              ? 'bg-emerald-500/15 text-emerald-400'
              : formation.msrBlockedLevel === 1
                ? 'bg-amber-500/15 text-amber-400'
                : 'bg-red-500/15 text-red-400'
          "
          role="img"
          :aria-label="msrFullLabel"
          :title="msrFullLabel"
        >
          {{ msrLabel }}
        </span>
        <span
          v-if="doneVisible"
          data-test="formation-tile-done"
          class="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold text-emerald-400"
        >
          <Check class="h-2.5 w-2.5" />
          Done
        </span>
        <span
          v-if="formation.supportUnitIds.length > 0"
          data-test="formation-tile-support"
          class="inline-flex min-w-0 items-center gap-0.5 rounded bg-muted px-1 py-0.5 text-[9px] font-semibold text-muted-foreground"
          :title="supportTitle"
        >
          <Link2 class="h-2.5 w-2.5 shrink-0" />
          Support {{ supportCount }}
        </span>
      </span>
    </button>
    <div class="flex items-center gap-1 border-t border-border/50 px-2 py-1">
      <Folder class="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
      <span
        data-test="formation-tile-folder"
        class="min-w-0 flex-1 truncate text-[9px] text-muted-foreground"
      >
        {{ folder ?? 'Unfiled' }}
      </span>
      <button
        type="button"
        data-test="formation-tile-folder-assign"
        class="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
        :aria-label="`Change folder for ${rosterFormation.name}`"
        :title="`Move ${rosterFormation.name} to a folder`"
        @click="emit('assign-folder')"
      >
        <FolderInput class="h-3 w-3" />
      </button>
    </div>
  </div>
</template>
