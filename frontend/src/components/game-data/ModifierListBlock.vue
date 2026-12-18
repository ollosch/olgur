<script setup lang="ts">
import { computed } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import TableNoteRefs from '@/components/game-data/TableNoteRefs.vue'
import TablePickerControl from '@/components/game-data/TablePickerControl.vue'
import {
  blockHasPicker,
  formatSignedInteger,
  modifierEntryContribution,
  sumModifierBlock,
} from '@/lib/tablePicker'
import { tableStyleClass } from '@/lib/tableStyles'
import type {
  TableModifierEntry,
  TableModifierListBlock,
  TableNote,
  TablePickerState,
} from '@/types/table'

defineOptions({ name: 'ModifierListBlock' })

const props = withDefaults(
  defineProps<{
    block: TableModifierListBlock
    notesById: Map<string, TableNote>
    pickerState: TablePickerState
    moduleId?: string | null
  }>(),
  {
    moduleId: null,
  },
)

const hasPicker = computed(() => blockHasPicker(props.block))
const pickerTotal = computed(() => sumModifierBlock(props.block, props.pickerState))

function entryContribution(entry: TableModifierEntry): number | null {
  return modifierEntryContribution(props.block.id, entry, props.pickerState)
}
</script>

<template>
  <section
    data-table-block
    :data-block-id="block.id"
    :data-block-kind="block.kind"
    class="space-y-2"
  >
    <h3
      data-table-block-title
      class="text-sm font-semibold text-foreground"
    >
      <RuleContent :content="block.title" :module-id="moduleId" />
    </h3>

    <div class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full border-collapse text-sm">
        <thead>
          <tr class="border-b border-border bg-muted/40">
            <th
              v-for="column in block.columns"
              :key="column.field"
              :data-column-field="column.field"
              class="px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              <RuleContent :content="column.label" :module-id="moduleId" />
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="entry in block.entries" :key="entry.id" :data-entry-id="entry.id">
            <td
              v-for="column in block.columns"
              :key="column.field"
              :data-cell-field="column.field"
              class="px-3 py-1.5 align-top"
            >
              <template v-if="column.field === 'value'">
                <span data-entry-value :class="tableStyleClass(entry.style)">
                  <RuleContent :content="String(entry.value)" :module-id="moduleId" />
                </span>
              </template>
              <template v-else>
                <span data-entry-label>
                  <RuleContent :content="entry.label" :module-id="moduleId" />
                </span>
                <TableNoteRefs :refs="entry.refs" :notes-by-id="notesById" />
                <div v-if="entry.picker" data-entry-picker class="mt-1">
                  <TablePickerControl
                    :block-id="block.id"
                    :item-id="entry.id"
                    :picker="entry.picker"
                    :state="pickerState"
                    :contribution="entryContribution(entry)"
                    :item-label="entry.label"
                  />
                </div>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="hasPicker"
      data-block-picker-total
      class="flex items-center justify-end gap-2 rounded-lg border border-border bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground"
    >
      <span>Selected total</span>
      <span data-picker-total-value class="font-semibold tabular-nums text-foreground">
        {{ formatSignedInteger(pickerTotal) }}
      </span>
    </div>
  </section>
</template>
