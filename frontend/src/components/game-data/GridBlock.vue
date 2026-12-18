<script setup lang="ts">
import { computed, ref } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import BlockPickerTotal from '@/components/game-data/BlockPickerTotal.vue'
import TableNoteRefs from '@/components/game-data/TableNoteRefs.vue'
import TablePickerControl from '@/components/game-data/TablePickerControl.vue'
import {
  blockHasPicker,
  gridRowContribution,
  sumGridBlock,
} from '@/lib/tablePicker'
import { tableStyleClass } from '@/lib/tableStyles'
import type {
  TableGridBlock,
  TableGridCell,
  TableGridCellPart,
  TableGridHeaderCell,
  TableGridRow,
  TableNote,
  TablePickerState,
  TableScalar,
} from '@/types/table'

defineOptions({ name: 'GridBlock' })

interface HeaderCellSlot {
  kind: 'cell'
  columnId: string
  cell: TableGridHeaderCell
  span: number
}

interface HeaderFillerSlot {
  kind: 'filler'
  columnId: string
  span: 1
}

type HeaderSlot = HeaderCellSlot | HeaderFillerSlot

const props = withDefaults(
  defineProps<{
    block: TableGridBlock
    notesById: Map<string, TableNote>
    pickerState: TablePickerState
    moduleId?: string | null
  }>(),
  {
    moduleId: null,
  },
)

const activeRowId = ref<string | null>(null)
const activeColumnId = ref<string | null>(null)

const hasPicker = computed(() => blockHasPicker(props.block))
const pickerTotal = computed(() => sumGridBlock(props.block, props.pickerState))

function rowContribution(row: TableGridRow): number | null {
  return gridRowContribution(props.block, row, props.pickerState)
}

const headerRows = computed(() =>
  props.block.header.map((row) => ({
    row,
    slots: layoutHeaderCells(row.cells),
  })),
)

function layoutHeaderCells(cells: TableGridHeaderCell[]): HeaderSlot[] {
  const cellsByColumn = new Map<string, TableGridHeaderCell>()
  for (const cell of cells) cellsByColumn.set(cell.col, cell)

  const slots: HeaderSlot[] = []

  for (let index = 0; index < props.block.columns.length; index++) {
    const columnId = props.block.columns[index] ?? ''
    const cell = cellsByColumn.get(columnId)

    if (cell) {
      const span = headerCellSpan(cell)
      slots.push({ kind: 'cell', columnId, cell, span })
      index += Math.max(span - 1, 0)
    } else {
      slots.push({ kind: 'filler', columnId, span: 1 })
    }
  }

  return slots
}

function toggleRow(rowId: string): void {
  activeRowId.value = activeRowId.value === rowId ? null : rowId
}

function toggleColumn(columnId: string): void {
  activeColumnId.value = activeColumnId.value === columnId ? null : columnId
}

function columnIdAt(index: number): string {
  return props.block.columns[index] ?? ''
}

function cellValue(cell: TableGridCell): TableScalar {
  if (typeof cell !== 'object') return cell
  return 'value' in cell ? cell.value : ''
}

function cellStyle(cell: TableGridCell): string | undefined {
  return typeof cell === 'object' && 'value' in cell ? cell.style : undefined
}

function cellRefs(cell: TableGridCell): string[] {
  return typeof cell === 'object' && 'value' in cell ? (cell.refs ?? []) : []
}

function cellParts(cell: TableGridCell): TableGridCellPart[] {
  return typeof cell === 'object' && 'parts' in cell ? cell.parts : []
}

function cellHighlightClass(rowId: string, columnId: string): string {
  const rowSelected = activeRowId.value === rowId
  const columnSelected = activeColumnId.value === columnId

  if (rowSelected && columnSelected) return 'bg-primary/20 ring-1 ring-inset ring-primary/50'
  if (rowSelected || columnSelected) return 'bg-primary/10'

  return ''
}

function headerCellSpan(cell: TableGridHeaderCell): number {
  return cell.span ?? 1
}

function slotCoversActiveColumn(slot: HeaderSlot): boolean {
  const active = activeColumnId.value
  if (!active) return false
  const slotIndex = props.block.columns.indexOf(slot.columnId)
  const activeIndex = props.block.columns.indexOf(active)
  if (slotIndex < 0 || activeIndex < 0) return false
  return activeIndex >= slotIndex && activeIndex < slotIndex + slot.span
}
</script>

<template>
  <section
    data-table-block
    :data-block-id="block.id"
    :data-block-kind="block.kind"
    class="space-y-2"
  >
    <h3 data-table-block-title class="text-sm font-semibold text-foreground">
      <RuleContent :content="block.title" :module-id="moduleId" />
    </h3>

    <div data-grid-scroll class="overflow-x-auto rounded-lg border border-border">
      <table data-grid-table class="w-full min-w-max border-collapse text-sm">
        <thead class="border-b border-border bg-muted/40">
          <tr
            v-for="(headerRow, headerIndex) in headerRows"
            :key="headerRow.row.id ?? `header-${headerIndex}`"
            data-grid-header-row
            :data-header-row-id="headerRow.row.id"
            class="border-b border-border"
          >
            <th
              scope="row"
              data-grid-header-label
              class="px-2 py-1 text-left text-xs font-semibold text-muted-foreground"
            >
              <RuleContent
                v-if="String(headerRow.row.label) !== ''"
                :content="String(headerRow.row.label)"
                :module-id="moduleId"
              />
            </th>

            <template v-for="slot in headerRow.slots" :key="slot.columnId">
              <th
                v-if="slot.kind === 'cell'"
                scope="col"
                :colspan="slot.span"
                :data-grid-col="slot.columnId"
                :data-grid-span="slot.span"
                :data-grid-col-selected="slotCoversActiveColumn(slot) ? 'true' : undefined"
                :class="[
                  'px-2 py-1 text-center align-bottom text-xs font-semibold text-foreground',
                  slotCoversActiveColumn(slot) ? 'bg-primary/10' : '',
                ]"
              >
                <button
                  type="button"
                  data-grid-header-col
                  :data-grid-col="slot.columnId"
                  :aria-pressed="activeColumnId === slot.columnId"
                  :class="[
                    'rounded px-1 py-0.5 transition-colors hover:bg-muted/60',
                    tableStyleClass(slot.cell.style),
                    activeColumnId === slot.columnId ? 'bg-primary/10 text-primary' : '',
                  ]"
                  @click="toggleColumn(slot.columnId)"
                >
                  <RuleContent
                    data-grid-header-value
                    :content="String(slot.cell.value)"
                    :module-id="moduleId"
                    :class="tableStyleClass(slot.cell.style)"
                  />
                  <TableNoteRefs :refs="slot.cell.refs" :notes-by-id="notesById" />
                </button>
              </th>
              <th
                v-else
                aria-hidden="true"
                data-grid-header-filler
                :data-grid-col="slot.columnId"
                :data-grid-col-selected="slotCoversActiveColumn(slot) ? 'true' : undefined"
                :class="['px-2 py-1', slotCoversActiveColumn(slot) ? 'bg-primary/10' : '']"
              ></th>
            </template>
          </tr>
        </thead>

        <tbody class="divide-y divide-border">
          <tr
            v-for="row in block.rows"
            :key="row.id"
            data-grid-row
            :data-grid-row-id="row.id"
            :data-grid-row-selected="activeRowId === row.id ? 'true' : undefined"
            :class="activeRowId === row.id ? 'bg-primary/10' : ''"
          >
            <th
              scope="row"
              class="px-2 py-1 text-left font-medium whitespace-nowrap text-foreground"
            >
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  data-grid-row-label
                  :data-grid-row-id="row.id"
                  :aria-pressed="activeRowId === row.id"
                  class="min-w-0 flex-1 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/60"
                  @click="toggleRow(row.id)"
                >
                  <RuleContent
                    :content="String(row.label)"
                    :module-id="moduleId"
                    :class="tableStyleClass(row.style)"
                  />
                  <TableNoteRefs :refs="row.refs" :notes-by-id="notesById" />
                </button>
                <span v-if="row.picker" data-grid-row-picker>
                  <TablePickerControl
                    :block-id="block.id"
                    :item-id="row.id"
                    :picker="row.picker"
                    :state="pickerState"
                    :contribution="rowContribution(row)"
                    :item-label="String(row.label)"
                  />
                </span>
              </div>
            </th>

            <td
              v-for="(cell, cellIndex) in row.cells"
              :key="`${row.id}-${columnIdAt(cellIndex)}`"
              data-grid-cell
              :data-grid-row-id="row.id"
              :data-grid-col="columnIdAt(cellIndex)"
              :data-grid-row-selected="activeRowId === row.id ? 'true' : undefined"
              :data-grid-col-selected="
                activeColumnId === columnIdAt(cellIndex) ? 'true' : undefined
              "
              :class="[
                'px-2 py-1 text-center align-middle whitespace-nowrap text-foreground',
                cellHighlightClass(row.id, columnIdAt(cellIndex)),
              ]"
            >
              <span
                v-if="cellParts(cell).length > 0"
                class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <span
                  v-for="part in cellParts(cell)"
                  :key="part.key"
                  data-grid-cell-part
                  :data-grid-cell-part-key="part.key"
                  class="inline-flex items-center"
                >
                  <TableNoteRefs :refs="part.refs" :notes-by-id="notesById" />
                  <RuleContent
                    data-grid-cell-value
                    :content="String(part.value)"
                    :module-id="moduleId"
                    :class="tableStyleClass(part.style)"
                  />
                </span>
              </span>
              <template v-else>
                <TableNoteRefs :refs="cellRefs(cell)" :notes-by-id="notesById" />
                <RuleContent
                  data-grid-cell-value
                  :content="String(cellValue(cell))"
                  :module-id="moduleId"
                  :class="tableStyleClass(cellStyle(cell))"
                />
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <BlockPickerTotal v-if="hasPicker" :total="pickerTotal" />
  </section>
</template>
