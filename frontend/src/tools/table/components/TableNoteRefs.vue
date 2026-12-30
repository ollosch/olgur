<script setup lang="ts">
import { tableStyleClass } from '@/tools/table/lib/tableStyles'
import type { TableNote } from '@/tools/table/types'

defineOptions({ name: 'TableNoteRefs' })

const props = withDefaults(
  defineProps<{
    refs?: string[]
    notesById: Map<string, TableNote>
  }>(),
  {
    refs: () => [],
  },
)

function noteFor(refId: string): TableNote | undefined {
  return props.notesById.get(refId)
}
</script>

<template>
  <template v-for="refId in props.refs" :key="refId">
    <sup
      v-if="noteFor(refId)?.marker"
      :data-table-note-ref="refId"
      :class="tableStyleClass(noteFor(refId)?.style)"
      class="mx-0.5"
    >{{ noteFor(refId)?.marker }}</sup>
  </template>
</template>
