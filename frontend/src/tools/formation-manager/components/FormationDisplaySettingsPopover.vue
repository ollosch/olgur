<script setup lang="ts">
import { Crosshair, Minus, Plus } from '@lucide/vue'
import type {
  FormationDisplayPreferenceKey,
  FormationDisplayPreferences,
} from '@/tools/formation-manager/lib/formationDisplayPreferences'

interface ArtilleryPoolSummary {
  sideId: string
  sideName: string
  unassignedArtilleryPoints: number
  totalArtilleryPoints: number
}

const props = defineProps<{
  preferences: FormationDisplayPreferences
  artilleryPools: ArtilleryPoolSummary[]
}>()

const emit = defineEmits<{
  toggle: [key: FormationDisplayPreferenceKey]
  'adjust-artillery-pool': [sideId: string, delta: number]
}>()

const options: { key: FormationDisplayPreferenceKey; label: string }[] = [
  { key: 'fatigue', label: 'Fatigue' },
  { key: 'artillery', label: 'Artillery' },
  { key: 'msr', label: 'MSR' },
  { key: 'preparedDefense', label: 'Prepared Defense' },
  { key: 'done', label: 'Done' },
]
</script>

<template>
  <div
    data-test="formation-display-settings-popover"
    role="dialog"
    aria-label="Formation Manager display settings"
    class="absolute top-full right-0 z-50 mt-1 w-64 rounded-md border border-border bg-popover p-2 text-xs text-popover-foreground shadow-md"
  >
    <p class="mb-1 px-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
      Display
    </p>
    <div class="space-y-1">
      <button
        v-for="option in options"
        :key="option.key"
        type="button"
        :data-test="`formation-display-toggle-${option.key}`"
        :aria-pressed="props.preferences[option.key]"
        :aria-label="`Toggle ${option.label}`"
        :title="`${props.preferences[option.key] ? 'Hide' : 'Show'} ${option.label}`"
        class="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left transition-colors active:bg-muted"
        :class="props.preferences[option.key] ? 'text-foreground' : 'text-muted-foreground'"
        @click="emit('toggle', option.key)"
      >
        <span>{{ option.label }}</span>
        <span class="text-[9px] font-semibold uppercase tracking-wide">
          {{ props.preferences[option.key] ? 'On' : 'Off' }}
        </span>
      </button>
    </div>

    <div
      v-if="props.preferences.artillery"
      data-test="formation-display-artillery-pools"
      class="mt-2 border-t border-border/70 pt-2"
    >
      <p class="mb-1 px-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
        Artillery pools
      </p>
      <div class="space-y-1.5">
        <div
          v-for="pool in props.artilleryPools"
          :key="pool.sideId"
          data-test="artillery-pool"
          :data-side-id="pool.sideId"
          class="rounded border border-border/70 bg-card/50 p-1.5"
        >
          <div class="mb-1 flex items-center justify-between gap-2">
            <span
              data-test="artillery-pool-side-name"
              class="flex min-w-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              <Crosshair class="h-3 w-3 shrink-0 text-sky-400" />
              <span class="truncate">{{ pool.sideName }}</span>
            </span>
            <span data-test="artillery-pool-total" class="shrink-0 text-[9px] text-muted-foreground">
              Total {{ pool.totalArtilleryPoints }}
            </span>
          </div>
          <div class="flex h-7 items-stretch rounded border border-border bg-secondary">
            <button
              type="button"
              data-test="artillery-pool-decrease"
              class="flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground transition-colors active:bg-muted disabled:opacity-30"
              :disabled="pool.unassignedArtilleryPoints <= 0"
              :aria-label="`Decrease ${pool.sideName} unassigned artillery points`"
              title="Remove one unassigned artillery point"
              @click="emit('adjust-artillery-pool', pool.sideId, -1)"
            >
              <Minus class="h-3 w-3" />
            </button>
            <span
              data-test="artillery-pool-value"
              class="flex min-w-0 flex-1 items-center justify-center border-x border-border/70 px-1.5 text-center text-[11px] font-bold tabular-nums text-foreground"
              :aria-label="`${pool.sideName} unassigned artillery points`"
            >
              {{ pool.unassignedArtilleryPoints }}
            </span>
            <button
              type="button"
              data-test="artillery-pool-increase"
              class="flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground transition-colors active:bg-muted"
              :aria-label="`Increase ${pool.sideName} unassigned artillery points`"
              title="Add one unassigned artillery point"
              @click="emit('adjust-artillery-pool', pool.sideId, 1)"
            >
              <Plus class="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
