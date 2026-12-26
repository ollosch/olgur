<script setup lang="ts">
import { computed } from 'vue'
import { Check, Crosshair, FolderInput, ShieldCheck } from '@lucide/vue'
import FormationStepLines from '@/components/formations/FormationStepLines.vue'
import {
  defaultFormationDisplayPreferences,
  type FormationDisplayPreferences,
} from '@/lib/formationDisplayPreferences'
import {
  formationMsrBadgeClass,
  formationMsrFullLabel,
  formationMsrShortLabel,
} from '@/lib/formationMarkers'
import { formationStepSegments, formationStepTotals, formationUsableArtilleryPoints } from '@/lib/formationState'
import type {
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationState,
  FormationSupportType,
} from '@/types/formation'

const SUPPORT_TYPE_ORDER: readonly FormationSupportType[] = ['red', 'limited', 'standOff']
const SUPPORT_PRECEDENCE: readonly FormationSupportType[] = ['red', 'standOff', 'limited']
const SUPPORT_TYPE_LABELS: Record<FormationSupportType, string> = {
  red: 'Red',
  limited: 'Limited',
  standOff: 'Stand-Off',
}
const SUPPORT_TYPE_UNDERLINES: Record<FormationSupportType, string> = {
  red: 'bg-red-500',
  limited: 'bg-white',
  standOff: 'bg-black ring-1 ring-white',
}

const props = withDefaults(
  defineProps<{
    formation: FormationState
    rosterFormation: FormationRosterFormation
    selected: boolean
    supportNames?: string[]
    independents?: FormationIndependentState[]
    rosterIndependents?: FormationRosterIndependent[]
    display?: FormationDisplayPreferences
  }>(),
  {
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
const countsLabel = computed(
  () =>
    `AV ${totals.value.av.steps}/${totals.value.av.startingSteps} · Non-AV ${totals.value.nonAv.steps}/${totals.value.nonAv.startingSteps}`,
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
const msrClass = computed(() => formationMsrBadgeClass(props.formation.msrBlockedLevel))

const supportLine = computed(
  (): {
    text: string
    label: string
    underline: { key: FormationSupportType; className: string }
  } | null => {
    if (props.formation.supportUnitIds.length === 0) return null
    const presentTypes = new Set<FormationSupportType>()
    for (const unitId of props.formation.supportUnitIds) {
      const rosterUnit =
        props.rosterFormation.units.find((unit) => unit.id === unitId) ??
        props.rosterIndependents.find((unit) => unit.id === unitId)
      if (rosterUnit?.supportType) presentTypes.add(rosterUnit.supportType)
    }
    if (presentTypes.size === 0) return null
    const types = SUPPORT_TYPE_ORDER.filter((type) => presentTypes.has(type)).map(
      (type) => SUPPORT_TYPE_LABELS[type],
    )
    const bestType = SUPPORT_PRECEDENCE.find((type) => presentTypes.has(type))!
    const names =
      props.supportNames.length > 0 ? props.supportNames : props.formation.supportUnitIds
    return {
      text: `Support: ${types.join(', ')}`,
      label: `Support: ${types.join(', ')} — ${names.join(', ')}`,
      underline: { key: bestType, className: SUPPORT_TYPE_UNDERLINES[bestType] },
    }
  },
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
      doneVisible ? 'brightness-[0.65]' : '',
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
    <div class="relative">
      <button
        type="button"
        data-test="formation-tile-folder-assign"
        class="absolute right-1 top-1 z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
        :aria-label="`Change folder for ${rosterFormation.name}`"
        :title="`Move ${rosterFormation.name} to a folder`"
        @click.stop="emit('assign-folder')"
      >
        <FolderInput class="h-3 w-3" />
      </button>
      <button
        type="button"
        data-test="formation-tile-select"
        class="flex min-h-[64px] w-full flex-col justify-between gap-1 px-2.5 py-2 text-left"
        :aria-pressed="selected"
        :title="rosterFormation.name"
        @click="emit('select')"
      >
        <span class="flex min-h-7 items-start gap-1 pr-7">
          <span class="relative min-w-0 pb-1">
            <span
              data-test="formation-tile-name"
              class="line-clamp-2 text-[12px] font-semibold leading-tight text-foreground"
            >
              {{ rosterFormation.name }}
            </span>
            <span
              v-if="supportLine"
              aria-hidden="true"
              data-test="formation-tile-name-underline"
              :data-support-type="supportLine.underline.key"
              class="absolute inset-x-0 bottom-0 h-0.5 rounded-full"
              :class="supportLine.underline.className"
            />
          </span>
          <span
            v-if="doneVisible"
            data-test="formation-tile-done"
            role="img"
            class="mt-0.5 inline-flex shrink-0 text-emerald-400"
            aria-label="Done"
            title="Done"
          >
            <Check class="h-3 w-3" />
          </span>
        </span>

        <span class="flex items-center justify-between gap-2">
          <span
            data-test="formation-tile-counts"
            class="text-[10px] font-semibold leading-tight tabular-nums text-foreground"
          >
            {{ countsLabel }}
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

        <span
          data-test="formation-tile-status"
          class="flex min-h-3.5 flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap"
        >
          <span
            v-if="display.fatigue"
            data-test="formation-tile-fatigue"
            class="inline-flex shrink-0 items-center rounded px-1 py-0.5 text-[9px] font-semibold"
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
            class="inline-flex shrink-0 items-center gap-0.5 rounded bg-primary/15 px-1 py-0.5 text-[9px] font-semibold text-primary"
          >
            <ShieldCheck class="h-2.5 w-2.5" />
            PD
          </span>
          <span
            v-if="display.artillery && usableArtillery > 0"
            data-test="formation-tile-artillery"
            class="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-400"
            :title="`Artillery ${usableArtillery} usable`"
            :aria-label="`Artillery ${usableArtillery} usable`"
          >
            <Crosshair class="h-2.5 w-2.5" />
            <span data-test="formation-tile-artillery-total">{{ usableArtillery }}</span>
          </span>
          <span
            v-if="display.msr"
            data-test="formation-tile-msr"
            :data-msr-level="formation.msrBlockedLevel"
            class="inline-flex shrink-0 items-center rounded px-1 py-0.5 text-[9px] font-semibold"
            :class="msrClass"
            role="img"
            :aria-label="msrFullLabel"
            :title="msrFullLabel"
          >
            {{ msrLabel }}
          </span>
        </span>

        <span
          v-if="supportLine"
          data-test="formation-tile-support-types"
          role="note"
          class="block truncate text-[9px] font-semibold text-muted-foreground"
          :title="supportLine.label"
          :aria-label="supportLine.label"
        >
          {{ supportLine.text }}
        </span>
      </button>
    </div>
  </div>
</template>
