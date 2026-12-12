<script setup lang="ts">
import { computed } from 'vue'
import { useOnline } from '@/composables/useOnline'
import { useContentStore } from '@/stores/content'

const { offline } = useOnline()
const contentStore = useContentStore()

const message = computed(() =>
  contentStore.liveSessionActive && contentStore.viewMode === 'draft'
    ? 'You are offline — your current draft is kept in memory. Unsaved changes are not saved until you reconnect.'
    : 'You are offline — showing cached released content in read-only mode.',
)
</script>

<template>
  <div
    v-if="offline"
    class="bg-amber-500/15 border-b border-amber-500/30 text-amber-400 text-xs font-medium px-4 py-1.5 text-center"
  >
    {{ message }}
  </div>
</template>
