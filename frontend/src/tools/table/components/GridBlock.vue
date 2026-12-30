<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import TableNoteRefs from '@/tools/table/components/TableNoteRefs.vue'
import { tableStyleClass } from '@/tools/table/lib/tableStyles'
import type {
  TableGridBlock,
  TableGridCell,
  TableGridCellPart,
  TableGridHeaderCell,
  TableNote,
  TableScalar,
} from '@/tools/table/types'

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
    moduleId?: string | null
  }>(),
  {
    moduleId: null,
  },
)

const activeRowId = ref<string | null>(null)
const activeColumnId = ref<string | null>(null)
const hoveredRowId = ref<string | null>(null)
const hoveredColumnId = ref<string | null>(null)
const scrollRef = ref<HTMLElement | null>(null)
const headerRowTops = ref<number[]>([])
let headerResizeObserver: ResizeObserver | null = null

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

function hoverCell(rowId: string, columnId: string): void {
  hoveredRowId.value = rowId
  hoveredColumnId.value = columnId
}

function leaveCell(rowId: string, columnId: string): void {
  if (hoveredRowId.value === rowId) hoveredRowId.value = null
  if (hoveredColumnId.value === columnId) hoveredColumnId.value = null
}

function hoverRow(rowId: string): void {
  hoveredRowId.value = rowId
  hoveredColumnId.value = null
}

function leaveRow(rowId: string): void {
  if (hoveredRowId.value === rowId) hoveredRowId.value = null
}

function hoverColumn(columnId: string): void {
  hoveredColumnId.value = columnId
  hoveredRowId.value = null
}

function leaveColumn(columnId: string): void {
  if (hoveredColumnId.value === columnId) hoveredColumnId.value = null
}

function clearHover(): void {
  hoveredRowId.value = null
  hoveredColumnId.value = null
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

  if (hoveredRowId.value === rowId || hoveredColumnId.value === columnId) return 'bg-muted/60'

  return ''
}

function rowLabelHighlightClass(rowId: string): string {
  return activeRowId.value === rowId ? 'bg-primary/10' : hoveredRowId.value === rowId ? 'bg-muted/60' : ''
}

function headerCellSpan(cell: TableGridHeaderCell): number {
  return cell.span ?? 1
}

function measureHeaderRowTops(): void {
  const scroll = scrollRef.value
  if (!scroll) return
  const rows = Array.from(
    scroll.querySelectorAll<HTMLElement>('thead tr[data-grid-header-row]'),
  )
  let offset = 0
  const tops = rows.map((row) => {
    const top = offset
    offset += row.getBoundingClientRect().height || row.offsetHeight
    return top
  })
  const changed =
    tops.length !== headerRowTops.value.length ||
    tops.some((value, index) => value !== headerRowTops.value[index])
  if (changed) headerRowTops.value = tops
}

function headerCellStyle(headerIndex: number): Record<string, string> | undefined {
  const top = headerRowTops.value[headerIndex]
  return top !== undefined && top > 0 ? { top: `${top}px` } : undefined
}

onMounted(() => {
  void nextTick(measureHeaderRowTops)
  const scroll = scrollRef.value
  if (!scroll || typeof ResizeObserver === 'undefined') return
  headerResizeObserver = new ResizeObserver(measureHeaderRowTops)
  headerResizeObserver.observe(scroll)
  const table = scroll.querySelector('table')
  if (table) headerResizeObserver.observe(table)
})

onBeforeUnmount(() => {
  headerResizeObserver?.disconnect()
  headerResizeObserver = null
})

watch(
  () => props.block.header,
  () => {
    void nextTick(measureHeaderRowTops)
  },
)

function slotCoversColumn(slot: HeaderSlot, columnId: string | null): boolean {
  if (!columnId) return false
  const slotIndex = props.block.columns.indexOf(slot.columnId)
  const targetIndex = props.block.columns.indexOf(columnId)
  if (slotIndex < 0 || targetIndex < 0) return false
  return targetIndex >= slotIndex && targetIndex < slotIndex + slot.span
}

function slotCoversActiveColumn(slot: HeaderSlot): boolean {
  return slotCoversColumn(slot, activeColumnId.value)
}

function slotCoversHoveredColumn(slot: HeaderSlot): boolean {
  return slotCoversColumn(slot, hoveredColumnId.value)
}

function headerHighlightClass(slot: HeaderSlot): string {
  if (slotCoversActiveColumn(slot)) return 'bg-primary/10'
  if (slotCoversHoveredColumn(slot)) return 'bg-muted/60'
  return ''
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

    <div
      ref="scrollRef"
      data-grid-scroll
      class="max-h-[70vh] overflow-auto overflow-x-auto rounded-lg border border-border"
      @mouseleave="clearHover"
    >
      <table data-grid-table class="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead class="bg-muted/40">
          <tr
            v-for="(headerRow, headerIndex) in headerRows"
            :key="headerRow.row.id ?? `header-${headerIndex}`"
            data-grid-header-row
            :data-header-row-id="headerRow.row.id"
          >
            <th
              scope="row"
              data-grid-header-label
              :style="headerCellStyle(headerIndex)"
              class="grid-sticky-header-cell sticky top-0 left-0 z-30 border-b border-border bg-card px-2 py-1 text-left text-xs font-semibold text-muted-foreground"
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
                :data-grid-col-hovered="slotCoversHoveredColumn(slot) ? 'true' : undefined"
                :style="headerCellStyle(headerIndex)"
                :class="[
                  'grid-sticky-header-cell sticky top-0 z-20 border-b border-border bg-card px-2 py-1 text-center align-bottom text-xs font-semibold text-foreground',
                  headerHighlightClass(slot),
                ]"
                @mouseenter="hoverColumn(slot.columnId)"
                @mouseleave="leaveColumn(slot.columnId)"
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
                  @mouseenter="hoverColumn(slot.columnId)"
                  @mouseleave="leaveColumn(slot.columnId)"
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
                :data-grid-col-hovered="slotCoversHoveredColumn(slot) ? 'true' : undefined"
                :style="headerCellStyle(headerIndex)"
                :class="[
                  'grid-sticky-header-cell sticky top-0 z-20 border-b border-border bg-card px-2 py-1',
                  headerHighlightClass(slot),
                ]"
                @mouseenter="hoverColumn(slot.columnId)"
                @mouseleave="leaveColumn(slot.columnId)"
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
              :data-grid-row-selected="activeRowId === row.id ? 'true' : undefined"
              :data-grid-row-hovered="hoveredRowId === row.id ? 'true' : undefined"
              :class="[
                'grid-sticky-row-cell sticky left-0 z-10 border-b border-border bg-card px-2 py-1 text-left font-medium whitespace-nowrap text-foreground',
                rowLabelHighlightClass(row.id),
              ]"
              @mouseenter="hoverRow(row.id)"
              @mouseleave="leaveRow(row.id)"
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
              :data-grid-row-hovered="hoveredRowId === row.id ? 'true' : undefined"
              :data-grid-col-hovered="hoveredColumnId === columnIdAt(cellIndex) ? 'true' : undefined"
              :class="[
                'border-b border-border px-2 py-1 text-center align-middle whitespace-nowrap text-foreground',
                cellHighlightClass(row.id, columnIdAt(cellIndex)),
              ]"
              @mouseenter="hoverCell(row.id, columnIdAt(cellIndex))"
              @mouseleave="leaveCell(row.id, columnIdAt(cellIndex))"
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
  </section>
</template>

<style scoped>
.grid-sticky-header-cell {
  background-color: var(--card);
}

.grid-sticky-header-cell[data-grid-col-selected='true'] {
  background-image: linear-gradient(
    color-mix(in oklab, var(--primary) 10%, transparent),
    color-mix(in oklab, var(--primary) 10%, transparent)
  );
}

.grid-sticky-header-cell[data-grid-col-hovered='true']:not([data-grid-col-selected='true']) {
  background-image: linear-gradient(
    color-mix(in oklab, var(--muted) 60%, transparent),
    color-mix(in oklab, var(--muted) 60%, transparent)
  );
}

.grid-sticky-row-cell {
  background-color: var(--card);
}

.grid-sticky-row-cell[data-grid-row-selected='true'] {
  background-image: linear-gradient(
    color-mix(in oklab, var(--primary) 10%, transparent),
    color-mix(in oklab, var(--primary) 10%, transparent)
  );
}

.grid-sticky-row-cell[data-grid-row-hovered='true']:not([data-grid-row-selected='true']) {
  background-image: linear-gradient(
    color-mix(in oklab, var(--muted) 60%, transparent),
    color-mix(in oklab, var(--muted) 60%, transparent)
  );
}
</style>
