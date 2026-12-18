<script setup lang="ts">
import { computed, reactive } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import GridBlock from '@/components/game-data/GridBlock.vue'
import ModifierListBlock from '@/components/game-data/ModifierListBlock.vue'
import TableContextControls from '@/components/game-data/TableContextControls.vue'
import TableHelperSummary from '@/components/game-data/TableHelperSummary.vue'
import { createTablePickerState } from '@/lib/tablePicker'
import { tableHelperForSlug } from '@/lib/tableHelpers'
import { tableStyleClass } from '@/lib/tableStyles'
import type {
  TableDocument,
  TableNote,
  TablePickerState,
} from '@/types/table'

defineOptions({ name: 'GameTable' })

const props = withDefaults(
  defineProps<{
    content: TableDocument
    moduleId?: string | null
    tableSlug?: string | null
  }>(),
  {
    moduleId: null,
    tableSlug: null,
  },
)

const notesById = computed((): Map<string, TableNote> => {
  const notes = new Map<string, TableNote>()
  for (const note of props.content.notes) notes.set(note.id, note)
  return notes
})

const contexts = computed(() => props.content.contexts ?? [])
const pickerState: TablePickerState = reactive(createTablePickerState(props.content))
const helperResult = computed(() => {
  const helper = tableHelperForSlug(props.tableSlug)
  if (!helper) return null
  return helper.calculate(props.content, pickerState)
})
</script>

<template>
  <article data-table-document class="space-y-4">
    <header>
      <h2 data-table-title class="text-base font-semibold text-foreground">
        <RuleContent :content="content.title" :module-id="moduleId" />
      </h2>
    </header>

    <TableContextControls
      v-if="contexts.length > 0"
      :contexts="contexts"
      :state="pickerState"
    />

    <TableHelperSummary v-if="helperResult" :result="helperResult" />

    <template v-for="block in content.blocks" :key="block.id">
      <ModifierListBlock
        v-if="block.kind === 'modifier_list'"
        :block="block"
        :notes-by-id="notesById"
        :picker-state="pickerState"
        :module-id="moduleId"
      />
      <GridBlock
        v-else-if="block.kind === 'grid'"
        :block="block"
        :notes-by-id="notesById"
        :picker-state="pickerState"
        :module-id="moduleId"
      />
    </template>

    <section
      v-if="content.notes.length > 0"
      data-table-notes
      class="space-y-1 border-t border-border pt-3"
    >
      <p
        v-for="note in content.notes"
        :key="note.id"
        :data-note-id="note.id"
        class="text-xs text-muted-foreground"
      >
        <span
          v-if="note.marker"
          data-table-note-marker
          :class="tableStyleClass(note.style)"
          class="mr-1"
        >{{ note.marker }}</span>
        <RuleContent
          v-if="note.text"
          data-table-note-text
          :content="note.text"
          :module-id="moduleId"
          :class="note.marker ? '' : tableStyleClass(note.style)"
        />
      </p>
    </section>
  </article>
</template>
