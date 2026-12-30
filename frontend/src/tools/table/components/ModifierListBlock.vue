<script setup lang="ts">
import RuleContent from '@/components/RuleContent.vue'
import TableNoteRefs from '@/tools/table/components/TableNoteRefs.vue'
import { formatFactor, formatSignedAmount } from '@/tools/table/lib/tableModifiers'
import { tableStyleClass } from '@/tools/table/lib/tableStyles'
import { plainRuleContentText } from '@/lib/renderContent'
import type {
  TableBucket,
  TableModifierEntry,
  TableModifierListBlock,
  TableNote,
} from '@/tools/table/types'

defineOptions({ name: 'ModifierListBlock' })

const props = withDefaults(
  defineProps<{
    block: TableModifierListBlock
    notesById: Map<string, TableNote>
    moduleId?: string | null
    buckets?: readonly TableBucket[]
    selectedEntryIds?: ReadonlySet<string>
    manualValues?: Readonly<Record<string, string>>
  }>(),
  {
    moduleId: null,
    buckets: () => [],
    selectedEntryIds: () => new Set<string>(),
    manualValues: () => ({}),
  },
)

const emit = defineEmits<{
  toggle: [entryId: string]
  'update-manual': [entryId: string, value: string]
}>()

function isManualEntry(entry: TableModifierEntry): boolean {
  return entry.bucket !== undefined && entry.manual === true
}

function isToggleEntry(entry: TableModifierEntry): boolean {
  return entry.bucket !== undefined && (typeof entry.amount === 'number' || entry.factor !== undefined)
}

function isSelected(entry: TableModifierEntry): boolean {
  return props.selectedEntryIds.has(entry.id)
}

function entryContribution(entry: TableModifierEntry): string {
  if (typeof entry.amount === 'number') return formatSignedAmount(entry.amount)
  if (entry.factor !== undefined) {
    return formatFactor(entry.factor)
  }
  return ''
}

function toggleAriaLabel(entry: TableModifierEntry): string {
  return `${plainRuleContentText(entry.label)} ${entryContribution(entry)}`.trim()
}

function manualAriaLabel(entry: TableModifierEntry): string {
  const label = plainRuleContentText(entry.label)
  const bucket = props.buckets.find((candidate) => candidate.id === entry.bucket)
  if (!bucket) return label
  return `${label} ${plainRuleContentText(bucket.label)}`.trim()
}

function onManualInput(entry: TableModifierEntry, event: Event): void {
  const target = event.target as HTMLInputElement | null
  emit('update-manual', entry.id, target?.value ?? '')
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
          <tr
            v-for="entry in block.entries"
            :key="entry.id"
            :data-entry-id="entry.id"
            :data-entry-selected="isSelected(entry) ? 'true' : undefined"
          >
            <td
              v-for="column in block.columns"
              :key="column.field"
              :data-cell-field="column.field"
              class="px-3 py-1.5 align-top"
            >
              <template v-if="column.field === 'value'">
                <template v-if="isManualEntry(entry)">
                  <span data-entry-value :class="tableStyleClass(entry.style)">
                    <RuleContent :content="String(entry.value)" :module-id="moduleId" />
                  </span>
                  <input
                    type="number"
                    step="1"
                    inputmode="numeric"
                    data-entry-manual-input
                    :value="props.manualValues[entry.id] ?? ''"
                    :aria-label="manualAriaLabel(entry)"
                    class="mt-1 block w-20 rounded-md border border-input bg-background px-1.5 py-0.5 text-sm text-foreground tabular-nums focus:outline-none focus:ring-1 focus:ring-ring"
                    @input="onManualInput(entry, $event)"
                  />
                </template>
                <button
                  v-else-if="isToggleEntry(entry)"
                  type="button"
                  data-entry-toggle
                  :aria-pressed="isSelected(entry) ? 'true' : 'false'"
                  :aria-label="toggleAriaLabel(entry)"
                  :class="[
                    'rounded px-1.5 py-0.5 text-left transition-colors',
                    isSelected(entry)
                      ? 'bg-primary/15 text-primary ring-1 ring-inset ring-primary/40'
                      : 'hover:bg-muted/60',
                  ]"
                  @click="emit('toggle', entry.id)"
                >
                  <span data-entry-value :class="tableStyleClass(entry.style)">
                    <RuleContent :content="String(entry.value)" :module-id="moduleId" />
                  </span>
                </button>
                <span
                  v-else
                  data-entry-value
                  :class="tableStyleClass(entry.style)"
                >
                  <RuleContent :content="String(entry.value)" :module-id="moduleId" />
                </span>
              </template>
              <template v-else>
                <span data-entry-label>
                  <RuleContent :content="entry.label" :module-id="moduleId" />
                </span>
                <TableNoteRefs :refs="entry.refs" :notes-by-id="notesById" />
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
