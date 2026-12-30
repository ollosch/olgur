<script setup lang="ts">
import { computed } from 'vue'
import GameTable from '@/tools/table/components/GameTable.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import RuleContent from '@/components/RuleContent.vue'
import TablePicker from '@/tools/table/components/TablePicker.vue'
import ToolSurface from '@/tools/shell/ToolSurface.vue'
import ToolSurfaceHeader from '@/tools/shell/ToolSurfaceHeader.vue'
import { useContentStore } from '@/stores/content'
import type { GameDatum } from '@/types/domain'
import type { TableDocument } from '@/tools/table/types'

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

const contentStore = useContentStore()

const title = computed((): string => props.table.name)
const content = computed((): TableDocument => props.table.content as unknown as TableDocument)
const availableTables = computed((): readonly GameDatum[] =>
  props.tables.length > 0 ? props.tables : [props.table],
)
const canProofread = computed((): boolean => contentStore.canProofread(props.table.module_id))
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
            class="min-w-0 shrink truncate text-base font-semibold text-foreground"
          >
            <RuleContent :content="content.title" :module-id="props.table.module_id" />
          </h2>
          <ProofreadToggle
            v-if="canProofread"
            entity-type="game_datum"
            :entity-id="props.table.id"
          />
          <span data-test="table-panel-title" class="sr-only">{{ title }}</span>
        </template>
        <TablePicker
          :model-value="props.table.id"
          :tables="availableTables"
          :selected-table="props.table"
          @select="emit('select', $event)"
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
