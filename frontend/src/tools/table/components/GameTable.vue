<script setup lang="ts">
import { computed } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import GridBlock from '@/tools/table/components/GridBlock.vue'
import ModifierListBlock from '@/tools/table/components/ModifierListBlock.vue'
import { tableStyleClass } from '@/tools/table/lib/tableStyles'
import type { TableDocument, TableNote } from '@/tools/table/types'

defineOptions({ name: 'GameTable' })

const props = withDefaults(
  defineProps<{
    content: TableDocument
    moduleId?: string | null
    showTitle?: boolean
  }>(),
  {
    moduleId: null,
    showTitle: true,
  },
)

const notesById = computed((): Map<string, TableNote> => {
  const notes = new Map<string, TableNote>()
  for (const note of props.content.notes) notes.set(note.id, note)
  return notes
})
</script>

<template>
  <article data-table-document class="space-y-4">
    <header v-if="showTitle">
      <h2 data-table-title class="text-base font-semibold text-foreground">
        <RuleContent :content="content.title" :module-id="moduleId" />
      </h2>
    </header>

    <template v-for="block in content.blocks" :key="block.id">
      <ModifierListBlock
        v-if="block.kind === 'modifier_list'"
        :block="block"
        :notes-by-id="notesById"
        :module-id="moduleId"
      />
      <GridBlock
        v-else-if="block.kind === 'grid'"
        :block="block"
        :notes-by-id="notesById"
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
