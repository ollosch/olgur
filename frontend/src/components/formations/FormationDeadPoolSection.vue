<script setup lang="ts">
import { Plus } from '@lucide/vue'
import type { FormationDeadPoolEntry, FormationRosterSide } from '@/types/formation'

const props = defineProps<{
  side: FormationRosterSide
  entries: FormationDeadPoolEntry[]
}>()

const emit = defineEmits<{
  restore: [entry: FormationDeadPoolEntry]
}>()
</script>

<template>
  <section
    data-test="dead-pool"
    :data-side-id="side.id"
    :aria-label="`${side.name} Dead Pool`"
    class="mt-2 rounded border border-red-500/30 bg-red-500/5 px-2 py-1.5"
  >
    <div class="flex items-center gap-2">
      <span class="text-[9px] font-semibold uppercase tracking-wide text-red-400">
        Dead Pool
      </span>
      <span class="ml-auto text-[9px] tabular-nums text-muted-foreground">
        {{ props.entries.length }}
      </span>
    </div>

    <div v-if="props.entries.length > 0" class="mt-1 space-y-1">
      <div
        v-for="entry in props.entries"
        :key="`${entry.source}:${entry.unitId}`"
        data-test="dead-pool-row"
        :data-unit-id="entry.unitId"
        :data-source="entry.source"
        class="flex items-center gap-1.5 rounded border border-border/60 bg-card/60 px-1.5 py-1"
      >
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline gap-1.5">
            <span
              data-test="dead-pool-unit-name"
              class="min-w-0 truncate text-[10px] font-medium text-foreground"
            >
              {{ entry.name }}
            </span>
            <span
              data-test="dead-pool-unit-origin"
              class="min-w-0 truncate text-[9px] text-muted-foreground"
            >
              {{ entry.origin }}
            </span>
          </div>
          <span
            data-test="dead-pool-steps"
            class="text-[9px] font-semibold tabular-nums text-red-400"
          >
            {{ entry.steps }} steps
          </span>
        </div>
        <button
          type="button"
          data-test="dead-pool-restore"
          class="inline-flex h-7 shrink-0 items-center gap-0.5 rounded border border-border bg-secondary px-1.5 text-[9px] font-semibold text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="entry.startingSteps <= 0"
          :aria-label="`Restore one step to ${entry.name}`"
          :title="`Restore one step to ${entry.name}`"
          @click="emit('restore', entry)"
        >
          <Plus class="h-3 w-3" />
          +1
        </button>
      </div>
    </div>
    <p
      v-else
      data-test="dead-pool-empty"
      class="mt-0.5 text-[9px] text-muted-foreground"
    >
      No eliminated units
    </p>
  </section>
</template>
