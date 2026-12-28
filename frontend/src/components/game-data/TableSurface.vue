<script setup lang="ts">
import { computed } from 'vue'
import GameTable from '@/components/game-data/GameTable.vue'
import RuleContent from '@/components/RuleContent.vue'
import TablePicker from '@/components/game-data/TablePicker.vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import ToolSurfaceHeader from '@/components/game-data/ToolSurfaceHeader.vue'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/types/table'

const props = withDefaults(
  defineProps<{
    table: GameDatum
    open: boolean
    tables?: readonly GameDatum[]
  }>(),
  {
    tables: () => [],
  },
)
const emit = defineEmits<{
  close: []
  select: [table: GameDatum]
}>()

const title = computed((): string => props.table.name)
const content = computed((): TableDocument => props.table.content as unknown as TableDocument)
const availableTables = computed((): readonly GameDatum[] =>
  props.tables.length > 0 ? props.tables : [props.table],
)

function selectTable(table: GameDatum): void {
  emit('select', table)
}
</script>

<template>
  <ToolSurface
    tool="table"
    :open="props.open"
    :title="title"
    @close="emit('close')"
    v-slot="{ chrome }"
  >
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <ToolSurfaceHeader :chrome="chrome">
        <template #title>
          <h2
            data-table-title
            class="min-w-0 flex-1 truncate text-base font-semibold text-foreground"
          >
            <RuleContent :content="content.title" :module-id="props.table.module_id" />
          </h2>
          <span data-test="table-panel-title" class="sr-only">{{ title }}</span>
        </template>
        <TablePicker
          :model-value="props.table.id"
          :tables="availableTables"
          :selected-table="props.table"
          @select="selectTable"
        />
      </ToolSurfaceHeader>

      <div class="min-h-0 flex-1 overflow-y-auto p-4">
        <GameTable
          :key="props.table.id"
          :content="content"
          :module-id="props.table.module_id"
          :show-title="false"
        />
      </div>
    </div>
  </ToolSurface>
</template>
