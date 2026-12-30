import { createPinia, setActivePinia } from 'pinia'
import { isReactive, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

describe('game data panel store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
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
    expect(panel.tableOpen).toBe(true)
    expect(panel.selectedTableId).toBe('table-ambush')
    expect(panel.sopOpen).toBe(false)

    panel.toggleSop()
    expect(panel.sopOpen).toBe(true)
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBe('table-ambush')

    panel.openTable('table-ambush')
    panel.closeTable()
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBe('table-ambush')
  })

  it('opens the SOP surface and closes any open Table while remembering its selection', () => {
    const panel = useGameDataPanelStore()

    panel.openTable('table-ambush')
    panel.openSop()

    expect(panel.sopOpen).toBe(true)
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBe('table-ambush')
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
    expect(panel.tableOpen).toBe(false)

    panel.openTable('table-ambush')
    expect(panel.tableOpen).toBe(true)
    expect(panel.selectedTableId).toBe('table-ambush')
    expect(panel.formationManagerOpen).toBe(false)

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.tableOpen).toBe(false)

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
    expect(panel.tableOpen).toBe(true)
    expect(panel.terrainChartOpen).toBe(false)

    panel.openTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.tableOpen).toBe(false)

    panel.openFormationManager()
    expect(panel.formationManagerOpen).toBe(true)
    expect(panel.terrainChartOpen).toBe(false)

    panel.toggleTerrainChart()
    expect(panel.terrainChartOpen).toBe(true)
    expect(panel.formationManagerOpen).toBe(false)
    expect(panel.sopOpen).toBe(false)
    expect(panel.tableOpen).toBe(false)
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
    expect(panel.tableOpen).toBe(true)
    expect(panel.selectedTableId).toBe('table-ambush')
    expect(panel.tankToolOpen).toBe(false)

    panel.openTankTool()
    expect(panel.tankToolOpen).toBe(true)
    expect(panel.tableOpen).toBe(false)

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
    expect(panel.tableOpen).toBe(false)
    expect(panel.formationManagerOpen).toBe(false)
  })

  it('toggles a Table surface with the remembered or fallback table and resets on request', () => {
    const panel = useGameDataPanelStore()

    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBeNull()

    panel.toggleTable(null)
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBeNull()

    panel.toggleTable('table-ambush')
    expect(panel.tableOpen).toBe(true)
    expect(panel.selectedTableId).toBe('table-ambush')

    panel.toggleTable('table-ift')
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBe('table-ambush')

    panel.openTable('table-ift')
    panel.closeTable()
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBe('table-ift')

    panel.toggleTable('table-ambush')
    expect(panel.tableOpen).toBe(true)
    expect(panel.selectedTableId).toBe('table-ift')

    panel.resetTable()
    expect(panel.tableOpen).toBe(false)
    expect(panel.selectedTableId).toBeNull()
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

  it('defaults the right tool panel to docked on large screens and modal on small screens', async () => {
    const viewport = installViewportMatchMedia(1200)
    const panel = useGameDataPanelStore()

    expect(panel.rightPanelPinned).toBe(true)
    expect(panel.rightPanelSurface).toBe('panel')

    viewport.setWidth(600)
    await nextTick()

    expect(panel.rightPanelPinned).toBe(false)
    expect(panel.rightPanelSurface).toBe('modal')
  })

  it('persists an explicit right-panel pin choice across sizes and keeps it independent of open/close', async () => {
    const viewport = installViewportMatchMedia(1200)
    const panel = useGameDataPanelStore()
    const settings = useAppSettingsStore()

    panel.toggleRightPanelPinned()
    expect(panel.rightPanelPinned).toBe(false)
    expect(panel.rightPanelSurface).toBe('modal')
    expect(settings.rightPanelPinned).toBe(false)
    await nextTick()
    expect(localStorage.getItem('settings.rightPanelPinned')).toBe('false')

    panel.openSop()
    panel.toggleSop()
    expect(panel.sopOpen).toBe(false)
    expect(panel.rightPanelPinned).toBe(false)

    viewport.setWidth(600)
    await nextTick()
    expect(panel.rightPanelSurface).toBe('modal')

    panel.toggleRightPanelPinned()
    expect(panel.rightPanelPinned).toBe(true)
    expect(panel.rightPanelSurface).toBe('panel')
    await nextTick()
    expect(localStorage.getItem('settings.rightPanelPinned')).toBe('true')

    viewport.setWidth(1200)
    await nextTick()
    expect(panel.rightPanelPinned).toBe(true)
    expect(panel.rightPanelSurface).toBe('panel')
  })

  it('derives the modal shortcut state from the active tool and right-panel surface', async () => {
    installViewportMatchMedia(600)
    const panel = useGameDataPanelStore()
    const settings = useAppSettingsStore()

    expect(panel.modalOpen).toBe(false)
    expect(panel.sopModalOpen).toBe(false)

    panel.openSop()
    expect(panel.modalOpen).toBe(true)
    expect(panel.sopModalOpen).toBe(true)

    settings.rightPanelPinned = true
    await nextTick()
    expect(panel.modalOpen).toBe(false)
    expect(panel.sopModalOpen).toBe(false)

    panel.openTable('table-ambush')
    expect(panel.sopOpen).toBe(false)
    expect(panel.sopModalOpen).toBe(false)
    expect(panel.modalOpen).toBe(false)

    settings.rightPanelPinned = false
    await nextTick()
    expect(panel.modalOpen).toBe(true)
    expect(panel.sopModalOpen).toBe(false)
  })
})
