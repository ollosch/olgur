<script setup lang="ts">
import { computed } from 'vue'
import { useOnline } from '@/composables/useOnline'
import { useContentStore } from '@/stores/content'

const { offline } = useOnline()
const contentStore = useContentStore()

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
</script>

<template>
  <div
    v-if="offline || contentStore.localReader"
    class="bg-amber-500/15 border-b border-amber-500/30 text-amber-400 text-xs font-medium px-4 py-1.5 text-center"
  >
    {{ message }}
  </div>
</template>
