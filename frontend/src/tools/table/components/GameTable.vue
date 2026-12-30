<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import GridBlock from '@/tools/table/components/GridBlock.vue'
import ModifierListBlock from '@/tools/table/components/ModifierListBlock.vue'
import {
  computeModifierTotals,
  modifierSummaryAnnouncement,
} from '@/tools/table/lib/tableModifiers'
import { tableStyleClass } from '@/tools/table/lib/tableStyles'
import type { TableDocument, TableModifierEntry, TableNote } from '@/tools/table/types'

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

const selectedEntryIds = ref<ReadonlySet<string>>(new Set())
const manualValues = ref<Readonly<Record<string, string>>>({})

const buckets = computed(() => props.content.buckets ?? [])
const modifierEntries = computed((): TableModifierEntry[] =>
  props.content.blocks.flatMap((block) =>
    block.kind === 'modifier_list' ? block.entries : [],
  ),
)
const bucketTotals = computed(() =>
  computeModifierTotals(
    buckets.value,
    modifierEntries.value,
    selectedEntryIds.value,
    manualValues.value,
  ),
)
const liveSummary = computed(() => modifierSummaryAnnouncement(bucketTotals.value))

function toggleEntry(entryId: string): void {
  const next = new Set(selectedEntryIds.value)
  if (next.has(entryId)) next.delete(entryId)
  else next.add(entryId)
  selectedEntryIds.value = next
}

function updateManualValue(entryId: string, value: string): void {
  manualValues.value = { ...manualValues.value, [entryId]: value }
}

function clearModifiers(): void {
  selectedEntryIds.value = new Set()
  manualValues.value = {}
}

watch(
  () => props.content,
  () => clearModifiers(),
)
</script>

<template>
  <article data-table-document class="space-y-4">
    <header v-if="showTitle">
      <h2 data-table-title class="text-base font-semibold text-foreground">
        <RuleContent :content="content.title" :module-id="moduleId" />
      </h2>
    </header>

    <section
      v-if="buckets.length > 0"
      data-table-summary
      class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2"
    >
      <div class="flex flex-wrap items-center gap-2">
        <div
          v-for="total in bucketTotals"
          :key="total.bucket.id"
          data-table-total
          :data-bucket-id="total.bucket.id"
          :data-bucket-type="total.bucket.type"
          class="inline-flex items-center gap-1.5 rounded-md bg-background px-2 py-1 text-xs"
        >
          <span data-bucket-label class="font-medium text-muted-foreground">
            {{ total.bucket.label }}
          </span>
          <span
            v-if="total.visible"
            data-bucket-total
            class="font-semibold tabular-nums text-foreground"
          >
            {{ total.display }}
          </span>
        </div>
      </div>

      <button
        type="button"
        data-table-clear
        class="ml-auto rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="clearModifiers"
      >
        Clear
      </button>

      <p
        role="status"
        aria-live="polite"
        data-table-summary-live
        class="sr-only"
      >
        {{ liveSummary }}
      </p>
    </section>

    <template v-for="block in content.blocks" :key="block.id">
      <ModifierListBlock
        v-if="block.kind === 'modifier_list'"
        :block="block"
        :notes-by-id="notesById"
        :module-id="moduleId"
        :buckets="buckets"
        :selected-entry-ids="selectedEntryIds"
        :manual-values="manualValues"
        @toggle="toggleEntry"
        @update-manual="updateManualValue"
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
