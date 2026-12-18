<script setup lang="ts">
import type { TableHelperResult } from '@/types/table'

defineOptions({ name: 'TableHelperSummary' })

defineProps<{
  result: TableHelperResult
}>()
</script>

<template>
  <section
    data-table-helper-summary
    :data-helper-available="result.available ? 'true' : 'false'"
    class="space-y-2 rounded-lg border border-border bg-muted/20 p-3"
  >
    <h3 data-helper-title class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {{ result.title }}
    </h3>
    <dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <div
        v-for="metric in result.metrics"
        :key="metric.id"
        :data-helper-metric="metric.id"
        :data-helper-unavailable="metric.unavailable ? 'true' : undefined"
        class="rounded border border-border/60 bg-background/40 px-2 py-1.5"
      >
        <dt class="text-[11px] text-muted-foreground">{{ metric.label }}</dt>
        <dd data-helper-value class="text-sm font-semibold tabular-nums text-foreground">
          {{ metric.value }}
        </dd>
      </div>
    </dl>
  </section>
</template>
