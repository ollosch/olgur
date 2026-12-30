import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'

describe('terrain chart session store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('starts with an empty search, no selected row, and no transient reveal overrides', () => {
    const store = useTerrainChartStore()

    expect(store.searchQuery).toBe('')
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })

  it('tracks the in-tool search query', () => {
    const store = useTerrainChartStore()

    store.setSearchQuery('woods')
    expect(store.searchQuery).toBe('woods')

    store.clearSearchQuery()
    expect(store.searchQuery).toBe('')
  })

  it('selects a row and clears selection with its transient overrides', () => {
    const store = useTerrainChartStore()

    store.selectRow('b-woods')
    store.setRevealOverrides({ chartIds: ['G', 'G'] })

    expect(store.selectedRowId).toBe('b-woods')
    expect(store.revealChartOverrides).toEqual(['G'])
    expect(localStorage.length).toBe(0)

    store.clearSelection()
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })

  it('sets a target row, clears the search, and keeps reveal overrides transient', () => {
    const store = useTerrainChartStore()
    store.setSearchQuery('woods')

    store.setTargetRow('g-dense-jungle')
    store.setRevealOverrides({ chartIds: ['G'] })

    expect(store.selectedRowId).toBe('g-dense-jungle')
    expect(store.searchQuery).toBe('')
    expect(store.revealChartOverrides).toEqual(['G'])
    expect(localStorage.length).toBe(0)
  })

  it('clears everything via reset', () => {
    const store = useTerrainChartStore()
    store.setSearchQuery('cactus')
    store.setTargetRow('f-cactus-hedge')
    store.setRevealOverrides({ chartIds: ['F'] })

    store.reset()
    expect(store.searchQuery).toBe('')
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })

  it('clears selection and overrides when the target is explicitly set to null', () => {
    const store = useTerrainChartStore()
    store.setTargetRow('b-woods')
    store.setRevealOverrides({ chartIds: ['G'] })

    store.setTargetRow(null)

    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })
})
