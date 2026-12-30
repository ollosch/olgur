import { plainRuleContentText } from '@/lib/renderContent'
import type { TableBucket, TableFactor, TableModifierEntry } from '@/tools/table/types'

export interface ModifierBucketTotal {
  bucket: TableBucket
  display: string
  visible: boolean
}

export function formatSignedAmount(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

function greatestCommonDivisor(left: number, right: number): number {
  let a = Math.abs(left)
  let b = Math.abs(right)
  while (b !== 0) {
    const remainder = a % b
    a = b
    b = remainder
  }
  return a === 0 ? 1 : a
}

export function reduceFactor(factor: TableFactor): TableFactor {
  const divisor = greatestCommonDivisor(factor.numerator, factor.denominator)
  return {
    numerator: factor.numerator / divisor,
    denominator: factor.denominator / divisor,
  }
}

export function multiplyFactors(left: TableFactor, right: TableFactor): TableFactor {
  return reduceFactor({
    numerator: left.numerator * right.numerator,
    denominator: left.denominator * right.denominator,
  })
}

export function formatFactor(factor: TableFactor): string {
  const reduced = reduceFactor(factor)
  if (reduced.denominator === 1) return `×${reduced.numerator}`
  return `×${reduced.numerator}/${reduced.denominator}`
}

export function parseManualInteger(raw: string | undefined): number {
  if (raw === undefined) return 0
  const trimmed = raw.trim()
  if (!/^[+-]?\d+$/.test(trimmed)) return 0
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isSafeInteger(parsed) || parsed === 0) return 0
  return parsed
}

export function computeModifierTotals(
  buckets: readonly TableBucket[],
  entries: readonly TableModifierEntry[],
  selectedEntryIds: ReadonlySet<string>,
  manualValues: Readonly<Record<string, string>> = {},
): ModifierBucketTotal[] {
  return buckets.map((bucket) => {
    if (bucket.type === 'additive') {
      const total = entries.reduce((sum, entry) => {
        if (entry.bucket !== bucket.id) return sum
        if (typeof entry.amount === 'number') {
          return selectedEntryIds.has(entry.id) ? sum + entry.amount : sum
        }
        if (entry.manual === true) {
          return sum + parseManualInteger(manualValues[entry.id])
        }
        return sum
      }, 0)
      return { bucket, display: formatSignedAmount(total), visible: true }
    }

    const product = entries.reduce<TableFactor>((current, entry) => {
      if (
        entry.bucket !== bucket.id ||
        entry.factor === undefined ||
        !selectedEntryIds.has(entry.id)
      ) {
        return current
      }
      return multiplyFactors(current, entry.factor)
    }, { numerator: 1, denominator: 1 })
    const isIdentity = product.numerator === product.denominator
    return {
      bucket,
      display: isIdentity ? '' : formatFactor(product),
      visible: !isIdentity,
    }
  })
}

export function modifierSummaryAnnouncement(totals: readonly ModifierBucketTotal[]): string {
  return totals
    .map((total) => {
      const display =
        !total.visible && total.bucket.type === 'multiplicative' ? '1' : total.display
      return `${plainRuleContentText(total.bucket.label)} ${display}`
    })
    .join(', ')
}
