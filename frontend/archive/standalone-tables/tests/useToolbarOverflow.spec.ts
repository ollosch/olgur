import { describe, it, expect } from 'vitest'
import { computeOverflow } from '@/composables/useToolbarOverflow'

function widths(pairs: [string, number][]): Map<string, number> {
  return new Map(pairs)
}

describe('computeOverflow', () => {
  it('shows everything when there is plenty of room', () => {
    const result = computeOverflow(
      ['b1', 'b2'],
      widths([
        ['b1', 60],
        ['b2', 60],
      ]),
      400,
    )

    expect(result.visibleBookmarkIds).toEqual(['b1', 'b2'])
    expect(result.hiddenBookmarkIds).toEqual([])
  })

  it('overflows the rightmost bookmarks into their own group', () => {
    const result = computeOverflow(
      ['b1', 'b2', 'b3'],
      widths([
        ['b1', 60],
        ['b2', 60],
        ['b3', 60],
      ]),
      140,
    )

    expect(result.visibleBookmarkIds).toEqual(['b1'])
    expect(result.hiddenBookmarkIds).toEqual(['b2', 'b3'])
  })

  it('overflows everything when the container is tiny', () => {
    const result = computeOverflow(
      ['b1'],
      widths([['b1', 60]]),
      20,
    )

    expect(result.visibleBookmarkIds).toEqual([])
    expect(result.hiddenBookmarkIds).toEqual(['b1'])
  })

  it('reports no hidden bookmarks when none are pinned', () => {
    const result = computeOverflow([], widths([]), 300)

    expect(result.visibleBookmarkIds).toEqual([])
    expect(result.hiddenBookmarkIds).toEqual([])
  })
})
