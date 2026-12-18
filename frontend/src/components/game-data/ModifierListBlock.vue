<script setup lang="ts">
import RuleContent from '@/components/RuleContent.vue'
import { tableStyleClass } from '@/lib/tableStyles'
import type { TableModifierListBlock, TableNote } from '@/types/table'

defineOptions({ name: 'ModifierListBlock' })

const props = withDefaults(
  defineProps<{
    block: TableModifierListBlock
    notesById: Map<string, TableNote>
    moduleId?: string | null
  }>(),
  {
    moduleId: null,
  },
)

function noteFor(refId: string): TableNote | undefined {
  return props.notesById.get(refId)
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
                <template v-for="refId in entry.refs ?? []" :key="refId">
                  <sup
                    v-if="noteFor(refId)?.marker"
                    :data-table-note-ref="refId"
                    :class="tableStyleClass(noteFor(refId)?.style)"
                    class="ml-0.5"
                  >{{ noteFor(refId)?.marker }}</sup>
                </template>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
