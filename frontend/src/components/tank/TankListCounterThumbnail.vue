<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mediaImageContextFor, mediaImageUrl } from '@/lib/renderContent'
import { counterBadgeForNation } from '@/lib/asl/nationBadge'
import { useSystemStore } from '@/stores/system'
import type { AslUnit } from '@/types/asl'

const props = defineProps<{
  unit: AslUnit
}>()

const systemStore = useSystemStore()

const imageContext = computed(() =>
  mediaImageContextFor(
    systemStore.currentSystem?.slug,
    systemStore.modules,
    props.unit.moduleId,
  ),
)

const counterImageUrl = computed(() => {
  const filename = props.unit.counterImage
  if (!filename) return null
  return mediaImageUrl(imageContext.value, 'units', filename)
})

const imageFailed = ref(false)

watch(
  () => [props.unit.id, props.unit.counterImage, counterImageUrl.value] as const,
  () => {
    imageFailed.value = false
  },
)

const showImage = computed(() => counterImageUrl.value !== null && !imageFailed.value)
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
      @error="imageFailed = true"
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
