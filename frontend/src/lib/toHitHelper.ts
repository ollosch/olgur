import type {
  TableDocument,
  TableGridBlock,
  TableGridCell,
  TableHelperMetric,
  TableHelperResult,
  TableModifierListBlock,
  TablePickerState,
} from '@/types/table'
import { formatSignedInteger, sumGridBlock, sumModifierBlock } from '@/lib/tablePicker'
import { formatProbability, twoD6ProbabilityAtMost } from '@/lib/twoD6'

export interface ToHitCalculation {
  basicTh: number | null
  c4Total: number
  modifiedTh: number | null
  drmTotal: number
  probability: number | null
}

function gridBlock(content: TableDocument, blockId: string): TableGridBlock | undefined {
  return content.blocks.find(
    (block): block is TableGridBlock => block.kind === 'grid' && block.id === blockId,
  )
}

function modifierBlock(content: TableDocument, blockId: string): TableModifierListBlock | undefined {
  return content.blocks.find(
    (block): block is TableModifierListBlock =>
      block.kind === 'modifier_list' && block.id === blockId,
  )
}

function basicThValue(cell: TableGridCell | undefined, color: string): number | null {
  if (cell === undefined || typeof cell !== 'object' || !('parts' in cell)) return null
  const part = cell.parts.find((candidate) => candidate.key === color)
  if (!part || typeof part.value !== 'number' || !Number.isFinite(part.value)) return null
  return part.value
}

export function calculateToHit(content: TableDocument, state: TablePickerState): ToHitCalculation {
  const targetType = state.contexts['target-type']
  const rangeBand = state.contexts['range-band']
  const thColor = state.contexts['th-color']

  const c3 = gridBlock(content, 'c3-to-hit')
  let basicTh: number | null = null
  if (c3 && typeof targetType === 'string' && typeof rangeBand === 'string' && typeof thColor === 'string') {
    const row = c3.rows.find((candidate) => candidate.id === targetType)
    const columnIndex = c3.columns.indexOf(rangeBand)
    if (row && columnIndex >= 0) {
      basicTh = basicThValue(row.cells[columnIndex], thColor)
    }
  }

  const c4 = gridBlock(content, 'c4-gun-ammo')
  const c4Total = c4 ? sumGridBlock(c4, state) : 0

  const c5 = modifierBlock(content, 'c5-firer-drm')
  const c6 = modifierBlock(content, 'c6-target-drm')
  const drmTotal = (c5 ? sumModifierBlock(c5, state) : 0) + (c6 ? sumModifierBlock(c6, state) : 0)

  const modifiedTh = basicTh === null ? null : basicTh + c4Total
  const probability =
    modifiedTh === null ? null : twoD6ProbabilityAtMost(modifiedTh - drmTotal)

  return { basicTh, c4Total, modifiedTh, drmTotal, probability }
}

export function toHitHelper(content: TableDocument, state: TablePickerState): TableHelperResult {
  const calculation = calculateToHit(content, state)
  const available = calculation.basicTh !== null

  const metrics: TableHelperMetric[] = [
    {
      id: 'basic-th',
      label: 'Basic TH#',
      value: calculation.basicTh === null ? '—' : String(calculation.basicTh),
      unavailable: calculation.basicTh === null,
    },
    {
      id: 'c4-total',
      label: 'C4 total',
      value: formatSignedInteger(calculation.c4Total),
    },
    {
      id: 'modified-th',
      label: 'Modified TH#',
      value: calculation.modifiedTh === null ? '—' : String(calculation.modifiedTh),
      unavailable: calculation.modifiedTh === null,
    },
    {
      id: 'drm-total',
      label: 'C5/C6 DRM total',
      value: formatSignedInteger(calculation.drmTotal),
    },
    {
      id: 'hit-probability',
      label: 'Hit probability',
      value:
        calculation.probability === null
          ? '—'
          : formatProbability(calculation.probability),
      unavailable: calculation.probability === null,
    },
  ]

  return { title: 'To Hit helper', available, metrics }
}
