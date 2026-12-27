<script setup lang="ts">
import type { AslUsageDetail } from '@/types/asl'

const props = defineProps<{
  usage: AslUsageDetail
}>()
</script>

<template>
  <div
    data-test="tank-reference-usage"
    :data-usage-code="props.usage.code"
    class="inline-flex flex-wrap items-baseline gap-x-1 rounded border border-border/70 bg-muted/20 px-2 py-1"
  >
    <span
      data-test="tank-reference-usage-code"
      class="text-[11px] font-semibold text-foreground"
    >{{ props.usage.code }}</span>
    <span
      data-test="tank-reference-usage-value"
      class="text-sm font-bold tabular-nums text-foreground"
    >{{ ' ' }}{{ props.usage.usageDisplay }}</span>
    <span
      v-if="props.usage.availabilityLabel"
      data-test="tank-reference-usage-availability"
      class="text-[11px] text-muted-foreground"
    >{{ ' ' }}{{ props.usage.availabilityLabel }}</span>
    <span
      v-for="(unknown, unknownIndex) in props.usage.unknownTokens"
      :key="unknownIndex"
      data-test="tank-reference-usage-unknown"
      class="rounded border border-dashed border-border/70 px-1 py-0.5 text-[10px] italic text-muted-foreground"
    >{{ ' ' }}unparsed: {{ unknown }}</span>
  </div>
</template>
