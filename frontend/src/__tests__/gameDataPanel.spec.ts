import { createPinia, setActivePinia } from 'pinia'
import { isReactive } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'

describe('game data panel store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('returns reactive SOP viewer state with reactive section and group sets', () => {
    const state = useGameDataPanelStore().getSopState('sop-1')

    expect(isReactive(state)).toBe(true)
    expect(isReactive(state.expandedSections)).toBe(true)
    expect(isReactive(state.expandedGroups)).toBe(true)
    expect(state.searchQuery).toBe('')
    expect(state.scrollTop).toBe(0)
  })

  it('owns the session-local SOP surface open state', () => {
    const panel = useGameDataPanelStore()

    expect(panel.sopOpen).toBe(false)
    expect(panel.sopModalOpen).toBe(false)

    panel.toggleSop()
    expect(panel.sopOpen).toBe(true)
    panel.toggleSop()
    expect(panel.sopOpen).toBe(false)
  })

  it('keeps one active tool: opening a table replaces SOP and opening SOP replaces a table', () => {
    const panel = useGameDataPanelStore()

    panel.toggleSop()
    expect(panel.sopOpen).toBe(true)

    panel.openTable('table-ambush')
    expect(panel.openTableId).toBe('table-ambush')
    expect(panel.sopOpen).toBe(false)

    panel.toggleSop()
    expect(panel.sopOpen).toBe(true)
    expect(panel.openTableId).toBeNull()

    panel.openTable('table-ambush')
    panel.closeTable()
    expect(panel.openTableId).toBeNull()
  })

  it('opens the SOP surface and clears any open Table', () => {
    const panel = useGameDataPanelStore()

    panel.openTable('table-ambush')
    panel.openSop()

    expect(panel.sopOpen).toBe(true)
    expect(panel.openTableId).toBeNull()
  })

  it('keeps one active tool with formation manager as well as SOP and tables', () => {
    const panel = useGameDataPanelStore()

    panel.toggleFormationManager()
    expect(panel.formationManagerOpen).toBe(true)

    panel.toggleSop()
    expect(panel.sopOpen).toBe(true)
    expect(panel.formationManagerOpen).toBe(false)

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.sopOpen).toBe(false)
    expect(panel.openTableId).toBeNull()

    panel.openTable('table-ambush')
    expect(panel.openTableId).toBe('table-ambush')
    expect(panel.formationManagerOpen).toBe(false)

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.openTableId).toBeNull()

    panel.toggleFormationManager()
    expect(panel.formationManagerOpen).toBe(false)
  })

  it('opens, toggles, and closes the Terrain Effects Chart tool', () => {
    const panel = useGameDataPanelStore()

    expect(panel.terrainChartOpen).toBe(false)

    panel.toggleTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)

    panel.toggleTerrainChart()
    expect(panel.terrainChartOpen).toBe(false)

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)

    panel.closeTerrainChart()
    expect(panel.terrainChartOpen).toBe(false)
  })

  it('keeps one active tool across SOP, tables, formation manager, and terrain chart', () => {
    const panel = useGameDataPanelStore()

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)

    panel.openSop()
    expect(panel.sopOpen).toBe(true)
    expect(panel.terrainChartOpen).toBe(false)

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.sopOpen).toBe(false)

    panel.openTable('table-ambush')
    expect(panel.openTableId).toBe('table-ambush')
    expect(panel.terrainChartOpen).toBe(false)

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.openTableId).toBeNull()

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.terrainChartOpen).toBe(false)

    panel.toggleTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.formationManagerOpen).toBe(false)
    expect(panel.sopOpen).toBe(false)
    expect(panel.openTableId).toBeNull()
  })

  it('opens, toggles, and closes the Tank Tool', () => {
    const panel = useGameDataPanelStore()

    expect(panel.tankToolOpen).toBe(false)

    panel.toggleTankTool()
    expect(panel.tankToolOpen).toBe(true)

    panel.toggleTankTool()
    expect(panel.tankToolOpen).toBe(false)

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)

    panel.closeTankTool()
    expect(panel.tankToolOpen).toBe(false)
  })

  it('keeps one active tool across SOP, tables, formation manager, terrain chart, and tank tool', () => {
    const panel = useGameDataPanelStore()

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)

    panel.openSop()
    expect(panel.sopOpen).toBe(true)
    expect(panel.tankToolOpen).toBe(false)

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)
    expect(panel.sopOpen).toBe(false)

    panel.openTable('table-ambush')
    expect(panel.openTableId).toBe('table-ambush')
    expect(panel.tankToolOpen).toBe(false)

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)
    expect(panel.openTableId).toBeNull()

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.tankToolOpen).toBe(false)

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)
    expect(panel.formationManagerOpen).toBe(false)

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.tankToolOpen).toBe(false)

    panel.toggleTankTool()
    expect(panel.tankToolOpen).toBe(true)
    expect(panel.terrainChartOpen).toBe(false)
    expect(panel.sopOpen).toBe(false)
    expect(panel.openTableId).toBeNull()
    expect(panel.formationManagerOpen).toBe(false)
  })

  it('shares the Tables picker open state with the toolbar and overlay', () => {
    const panel = useGameDataPanelStore()

    expect(panel.tablePickerOpen).toBe(false)

    panel.openTablePicker()
    expect(panel.tablePickerOpen).toBe(true)

    panel.tablePickerOpen = false
    expect(panel.tablePickerOpen).toBe(false)

    panel.openTablePicker()
    panel.closeTablePicker()
    expect(panel.tablePickerOpen).toBe(false)
  })

  it('keeps remembered state per SOP and starts fresh in a new store', () => {
    const panel = useGameDataPanelStore()
    const first = panel.getSopState('sop-1')
    first.searchQuery = 'night'
    first.expandedSections.add('phase:rally')
    first.expandedGroups.add('terrain')
    first.scrollTop = 240

    const second = panel.getSopState('sop-2')
    expect(second).not.toBe(first)
    expect(second.searchQuery).toBe('')
    expect(second.expandedSections.size).toBe(0)
    expect(second.expandedGroups.size).toBe(0)
    expect(second.scrollTop).toBe(0)

    setActivePinia(createPinia())
    const fresh = useGameDataPanelStore().getSopState('sop-1')
    expect(fresh.searchQuery).toBe('')
    expect(fresh.expandedSections.size).toBe(0)
    expect(fresh.expandedGroups.size).toBe(0)
    expect(fresh.scrollTop).toBe(0)
  })
})
