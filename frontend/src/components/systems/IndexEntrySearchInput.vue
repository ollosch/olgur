<script setup lang="ts">
import { computed, ref } from 'vue'
import { useContentStore } from '@/stores/content'
import type { IndexEntry } from '@/types/domain'
import { rankIndexEntryMatches } from '@/lib/search'

import { Input } from '@/components/ui/input'

interface Props {
  moduleId: string
  excludedIds?: Set<string>
  excludedTerms?: Set<string>
  rootOnly?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  select: [entry: IndexEntry]
}>()

const contentStore = useContentStore()
const search = ref('')

const results = computed((): IndexEntry[] => {
  const moduleEntries = contentStore.indexEntriesByModule[props.moduleId] ?? []
  const candidates = moduleEntries.filter(
    (entry) =>
      (!props.rootOnly || entry.parent_id === null) &&
      !props.excludedIds?.has(entry.id) &&
      !props.excludedTerms?.has(entry.term),
  )

  return rankIndexEntryMatches(candidates, search.value, {
    matchDefinitions: false,
    rootFirst: false,
  }).map((match) => match.entry)
})

function select(entry: IndexEntry): void {
  search.value = ''
  emit('select', entry)
}
</script>

<template>
  <div class="relative">
    <Input
      v-model="search"
      placeholder="Search by term…"
      autocomplete="off"
      @keydown.enter.prevent
    />
    <div
      v-if="search.trim()"
      class="absolute z-50 top-full left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-md border border-border bg-popover shadow-md"
    >
      <div v-if="results.length === 0" class="py-6 text-center text-sm text-muted-foreground">
        No matching entries
      </div>
      <button
        v-for="result in results"
        :key="result.id"
        type="button"
        class="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent cursor-pointer"
        @click="select(result)"
      >
        <span class="text-foreground/80 min-w-0 truncate">{{ result.term }}</span>
      </button>
    </div>
  </div>
</template>
