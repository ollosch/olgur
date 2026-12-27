import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTerrainChartStore } from '@/stores/terrainChart'

describe('terrain chart session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('starts with an empty search, no target, and no transient reveal overrides', () => {
    const store = useTerrainChartStore()

    expect(store.searchQuery).toBe('')
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
  })

  it('tracks the in-tool search query', () => {
    const store = useTerrainChartStore()

    store.setSearchQuery('woods')
    expect(store.searchQuery).toBe('woods')

    store.clearSearchQuery()
    expect(store.searchQuery).toBe('')
  })

  it('sets a target row, clears the search, and keeps reveal overrides transient', () => {
    const store = useTerrainChartStore()
    store.setSearchQuery('woods')

    store.setTargetRow('g-dense-jungle')
    store.setRevealOverrides({ chartIds: ['G', 'G'], rowIds: ['g-dense-jungle', 'b-woods'] })

    expect(store.targetRowId).toBe('g-dense-jungle')
    expect(store.searchQuery).toBe('')
    expect(store.revealChartOverrides).toEqual(['G'])
    expect(store.revealRowOverrides).toEqual(['g-dense-jungle', 'b-woods'])
    expect(localStorage.length).toBe(0)

    store.clearHighlight()
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
  })

  it('clears only highlight state via clearHighlight and everything via reset', () => {
    const store = useTerrainChartStore()
    store.setSearchQuery('cactus')
    store.setTargetRow('f-cactus-hedge')
    store.setRevealOverrides({ chartIds: ['F'], rowIds: ['f-cactus-hedge'] })

    store.clearHighlight()
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])

    store.setSearchQuery('cactus')
    store.setTargetRow('f-cactus-hedge')
    store.setRevealOverrides({ chartIds: ['F'], rowIds: ['f-cactus-hedge'] })

    store.reset()
    expect(store.searchQuery).toBe('')
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
  })

  it('clears target and overrides when the target is explicitly set to null', () => {
    const store = useTerrainChartStore()
    store.setTargetRow('b-woods')
    store.setRevealOverrides({ chartIds: ['G'], rowIds: ['g-dense-jungle'] })

    store.setTargetRow(null)

    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
  })
})
