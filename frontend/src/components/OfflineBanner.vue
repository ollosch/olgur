<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { X } from '@lucide/vue'
import { useOnline } from '@/composables/useOnline'
import { useContentStore } from '@/stores/content'

const { offline } = useOnline()
const contentStore = useContentStore()

const active = computed((): boolean => offline.value || contentStore.localReader)
const dismissed = ref(false)

const message = computed(() => {
  if (contentStore.draftSessionActive && contentStore.effectiveViewMode === 'draft') {
    return 'You are offline — your current draft is kept in memory. Unsaved changes are not saved until you reconnect.'
  }
  if (contentStore.effectiveViewMode === 'draft') {
    return offline.value
      ? 'You are offline — showing the Draft copy saved on this device in read-only mode.'
      : 'You are signed out — showing the Draft copy saved on this device in read-only mode.'
  }
  return offline.value
    ? 'You are offline — showing cached released content in read-only mode.'
    : 'You are signed out — showing cached released content in read-only mode.'
})

// Re-show when connectivity or the reader state changes so a new notice is
// never silently hidden behind an earlier dismissal.
watch([active, message], () => {
  dismissed.value = false
})
</script>

<template>
  <div
    v-if="active && !dismissed"
    data-test="offline-banner"
    role="status"
    class="relative bg-amber-500/15 border-b border-amber-500/30 text-amber-400 text-xs font-medium px-8 py-1.5 text-center"
  >
    {{ message }}
    <button
      type="button"
      data-test="offline-banner-dismiss"
      aria-label="Dismiss notice"
      title="Dismiss"
      class="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded text-amber-400/80 transition-colors hover:bg-amber-500/15 hover:text-amber-300"
      @click="dismissed = true"
    >
      <X class="w-3.5 h-3.5" />
    </button>
  </div>
</template>
