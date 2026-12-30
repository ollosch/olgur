<script setup lang="ts">
import { computed } from 'vue'
import { useUnitCounterImages } from '@/tools/tank/lib/useUnitCounterImages'
import { counterBadgeForNation } from '@/tools/tank/lib/nationBadge'
import type { AslUnit } from '@/tools/tank/types'

const props = defineProps<{
  unit: AslUnit
}>()

const {
  frontUrl: counterImageUrl,
  frontVisible: showImage,
  onFrontError,
} = useUnitCounterImages(() => props.unit)
const fallbackBadge = computed(() => counterBadgeForNation(props.unit.nation))
</script>

<template>
  <span
    data-test="tank-reference-row-counter"
    class="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded"
  >
    <img
      v-if="showImage"
      data-test="tank-reference-row-thumbnail"
      :src="counterImageUrl!"
      :alt="`${unit.name} counter`"
      loading="lazy"
      decoding="async"
      class="h-8 w-8 object-contain"
      @error="onFrontError"
    />
    <span
      v-else
      data-test="tank-reference-row-fallback"
      role="img"
      :aria-label="fallbackBadge.accessibleLabel"
      class="flex h-8 w-8 items-center justify-center rounded text-[10px] font-bold uppercase tracking-tight"
      :class="fallbackBadge.toneClass"
    >
      {{ fallbackBadge.code }}
    </span>
  </span>
</template>
