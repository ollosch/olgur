<script setup lang="ts">
import type { AslFeatureChip } from '@/tools/tank/types'

const props = defineProps<{
  chips: AslFeatureChip[]
}>()
</script>

<template>
  <div
    data-test="tank-reference-features"
    role="list"
    class="flex flex-wrap items-center gap-1"
  >
    <span
      v-for="chip in props.chips"
      :key="chip.key"
      role="listitem"
      data-test="tank-reference-feature-chip"
      :data-feature-kind="chip.kind"
      class="inline-flex min-h-6 items-center rounded border px-1.5 py-0.5 text-[10px] font-medium"
      :class="
        chip.kind === 'unknown'
          ? 'border-dashed border-border/70 bg-muted/20 italic text-muted-foreground'
          : chip.kind === 'rule-token'
            ? 'border-primary/30 bg-primary/10 text-primary'
            : 'border-border/70 bg-muted/30 text-foreground'
      "
    >
      {{ chip.label }}
    </span>
  </div>
</template>
