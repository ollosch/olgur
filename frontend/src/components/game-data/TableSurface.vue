<script setup lang="ts">
import { computed } from 'vue'
import GameTable from '@/components/game-data/GameTable.vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/types/table'

const props = defineProps<{
  table: GameDatum
  open: boolean
}>()
const emit = defineEmits<{
  close: []
}>()

const title = computed((): string => props.table.name)
const content = computed((): TableDocument => props.table.content as unknown as TableDocument)
</script>

<template>
  <ToolSurface tool="table" :open="props.open" :title="title" @close="emit('close')">
    <div class="min-h-0 flex-1 overflow-y-auto p-4">
      <GameTable
        :key="props.table.id"
        :content="content"
        :module-id="props.table.module_id"
        :table-slug="props.table.slug"
      />
    </div>
  </ToolSurface>
</template>
