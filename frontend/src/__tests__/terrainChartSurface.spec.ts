import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TerrainChartSurface from '@/components/game-data/TerrainChartSurface.vue'
import {
  TERRAIN_CHART_PREFERENCES_STORAGE_KEY,
  defaultTerrainChartPreferences,
  loadTerrainChartPreferences,
  saveTerrainChartPreferences,
  type TerrainChartPreferences,
} from '@/lib/terrainChartPreferences'
import { useTerrainChartStore } from '@/stores/terrainChart'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

function mountSurface(options: { open?: boolean; preferences?: TerrainChartPreferences } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (options.preferences) saveTerrainChartPreferences(options.preferences)
  const open = ref(options.open ?? true)
  const wrapper = mount(
    defineComponent({
      components: { TerrainChartSurface },
      setup: () => ({ open }),
      template: `<TerrainChartSurface :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, pinia }
}

function panel(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
  return wrapper.find('[data-test="terrain-chart-panel"]')
}

function rows(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
  return panel(wrapper).findAll('tbody tr[data-terrain-row-id]')
}

function rowLabels(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
  return rows(wrapper).map((row) => row.find('[data-test="terrain-chart-label"]').text())
}

function rowIds(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
  return rows(wrapper).map((row) => row.attributes('data-terrain-row-id'))
}

describe('TerrainChartSurface — layout and table', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders inside the shared tool panel with fixed controls and a scrolling table area', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    expect(surfacePanel.exists()).toBe(true)
    expect(surfacePanel.attributes('data-tool')).toBe('terrain-chart')
    expect(surfacePanel.find('[data-test="terrain-chart-panel-title"]').text()).toBe(
      'Terrain Effects Chart',
    )

    const surface = surfacePanel.find('[data-test="terrain-chart-surface"]')
    expect(surface.exists()).toBe(true)
    expect(surfacePanel.find('[data-test="terrain-chart-controls"]').classes()).toContain(
      'shrink-0',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-body"]').classes()).toEqual(
      expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']),
    )
    expect(
      surfacePanel.find('[data-test="terrain-chart-table-scroll"]').classes(),
    ).toEqual(
      expect.arrayContaining([
        'h-full',
        'min-h-0',
        'overflow-x-auto',
        'overflow-y-auto',
      ]),
    )
  })

  it('renders inside the shared tool modal on narrow viewports and emits close', async () => {
    installViewportMatchMedia(1200)
    const { wrapper, open } = mountSurface()
    const modal = wrapper.find('[data-test="terrain-chart-modal"]')

    expect(modal.exists()).toBe(true)
    expect(wrapper.find('[data-test="terrain-chart-panel"]').exists()).toBe(false)
    expect(modal.attributes('data-tool')).toBe('terrain-chart')
    expect(modal.text()).toContain('Terrain Effects Chart')
    expect(wrapper.findComponent({ name: 'DialogDescription' }).text()).toBe(
      'Terrain Effects Chart',
    )

    await modal.find('[data-test="terrain-chart-panel-close"]').trigger('click')
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="terrain-chart-modal"]').exists()).toBe(false)
  })

  it('shows default columns and 49 base-chart rows in one flat alphabetical table', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    expect(
      surfacePanel
        .findAll('thead th[data-column-id]')
        .map((cell) => cell.attributes('data-column-id')),
    ).toEqual([
      'rule',
      'terrain',
      'example',
      'los',
      'tem',
      'infantry',
      'cavalry',
      'horse_drawn',
      'motorcycle',
      'armored_car',
      'fully_tracked',
      'halftrack',
      'truck',
      'fortifiable',
    ])
    expect(surfacePanel.findAll('thead th[scope="col"]')).toHaveLength(14)
    expect(surfacePanel.findAll('tbody tr')).toHaveLength(49)
    expect(surfacePanel.findAll('tbody tr[data-terrain-row-id]')).toHaveLength(49)

    expect(surfacePanel.find('tbody tr').find('th[scope="row"]').exists()).toBe(true)
    expect(surfacePanel.find('tbody tr').attributes('data-terrain-row-id')).toBe('b-bocage')
    const allBodyRows = surfacePanel.findAll('tbody tr')
    expect(allBodyRows[allBodyRows.length - 1]?.attributes('data-terrain-row-id')).toBe(
      'b-wrecked-rail-cars',
    )

    const labels = rowLabels(wrapper)
    expect(labels[0]).toBe('Bocage')
    expect(labels[labels.length - 1]).toBe('Wrecked Rail Cars')
    expect(labels.map((label) => label.toLowerCase())).toEqual(
      [...labels].map((label) => label.toLowerCase()).sort((a, b) => a.localeCompare(b)),
    )
    expect(
      rows(wrapper).every(
        (row) => row.find('[data-test="terrain-chart-badge"]').text() === 'B',
      ),
    ).toBe(true)
  })

  it('toggles DTO and PTO immediately, keeping one flat table with chart badges', async () => {
    const { wrapper } = mountSurface()
    const dto = () => panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]')
    const pto = () => panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]')

    expect(dto().attributes('aria-pressed')).toBe('false')
    expect(pto().attributes('aria-pressed')).toBe('false')

    await dto().trigger('click')
    expect(dto().attributes('aria-pressed')).toBe('true')
    expect(loadTerrainChartPreferences().dto).toBe(true)
    expect(rows(wrapper)).toHaveLength(66)
    const dtoIds = rowIds(wrapper)
    expect(dtoIds.indexOf('b-open-ground')).toBeLessThan(dtoIds.indexOf('f-open-ground'))
    expect(
      panel(wrapper)
        .find('tbody tr[data-terrain-row-id="f-open-ground"] [data-test="terrain-chart-badge"]')
        .text(),
    ).toBe('F')
    expect(rowLabels(wrapper).map((label) => label.toLowerCase())).toEqual(
      rowLabels(wrapper)
        .map((label) => label.toLowerCase())
        .sort((a, b) => a.localeCompare(b)),
    )

    await pto().trigger('click')
    expect(pto().attributes('aria-pressed')).toBe('true')
    expect(loadTerrainChartPreferences().pto).toBe(true)
    expect(rows(wrapper)).toHaveLength(88)
    expect(loadTerrainChartPreferences()).toMatchObject({ dto: true, pto: true })
    expect(
      panel(wrapper)
        .find('tbody tr[data-terrain-row-id="g-dense-jungle"] [data-test="terrain-chart-badge"]')
        .text(),
    ).toBe('G')

    await dto().trigger('click')
    expect(loadTerrainChartPreferences().dto).toBe(false)
    expect(rows(wrapper)).toHaveLength(71)
    expect(
      panel(wrapper).find('tbody tr[data-terrain-row-id="f-open-ground"]').exists(),
    ).toBe(false)
    expect(
      panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]').exists(),
    ).toBe(true)
  })

  it('renders only the stored visible columns and rows', () => {
    const preferences: TerrainChartPreferences = {
      pto: true,
      dto: true,
      hiddenColumns: ['example', 'truck'],
      hiddenRows: ['b-woods', 'f-sand'],
    }
    const { wrapper } = mountSurface({ preferences })
    const surfacePanel = panel(wrapper)

    const headers = surfacePanel
      .findAll('thead th[data-column-id]')
      .map((cell) => cell.attributes('data-column-id'))
    expect(headers).toContain('rule')
    expect(headers).toContain('terrain')
    expect(headers).toContain('kindle')
    expect(headers).toContain('notes')
    expect(headers).not.toContain('example')
    expect(headers).not.toContain('truck')

    const ids = rowIds(wrapper)
    expect(ids).toHaveLength(86)
    expect(ids).not.toContain('b-woods')
    expect(ids).not.toContain('f-sand')
    expect(ids).toContain('f-open-ground')
    expect(ids).toContain('g-dense-jungle')
    expect(rowLabels(wrapper).map((label) => label.toLowerCase())).toEqual(
      rowLabels(wrapper)
        .map((label) => label.toLowerCase())
        .sort((a, b) => a.localeCompare(b)),
    )
  })

  it('renders sticky terrain cells, concealment/rally styles, and multi-line cells', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    const terrainHeader = surfacePanel.find('thead th[data-column-id="terrain"]')
    expect(terrainHeader.classes()).toEqual(expect.arrayContaining(['sticky', 'left-0']))
    expect(surfacePanel.find('thead').classes()).toEqual(
      expect.arrayContaining(['sticky', 'top-0']),
    )

    const woods = surfacePanel.find('tbody tr[data-terrain-row-id="b-woods"]')
    expect(woods.find('th[data-column-id="terrain"]').classes()).toEqual(
      expect.arrayContaining(['sticky', 'left-0']),
    )
    const woodsLabel = woods.find('[data-test="terrain-chart-label"]')
    expect(woodsLabel.classes()).toEqual(expect.arrayContaining(['text-red-400', 'underline']))

    const brushLabel = surfacePanel
      .find('tbody tr[data-terrain-row-id="b-brush"] [data-test="terrain-chart-label"]')
    expect(brushLabel.classes()).toContain('text-red-400')
    expect(brushLabel.classes()).not.toContain('underline')

    const entrenchmentLabel = surfacePanel
      .find(
        'tbody tr[data-terrain-row-id="b-entrenchment-trench"] [data-test="terrain-chart-label"]',
      )
    expect(entrenchmentLabel.classes()).toContain('underline')
    expect(entrenchmentLabel.classes()).not.toContain('text-red-400')

    const multiLineCell = surfacePanel.find(
      'tbody tr[data-terrain-row-id="b-entrenchment-trench"] td[data-column-id="fully_tracked"]',
    )
    expect(multiLineCell.classes()).toContain('whitespace-pre-line')
    expect(multiLineCell.element.textContent).toContain('\n')
  })

  it('filters terrain rows with the in-tool search and clears without mutating preferences', async () => {
    const preferences = defaultTerrainChartPreferences()
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const search = surfacePanel.find('[data-test="terrain-chart-search"]')

    expect(search.attributes('aria-label')).toBe('Search terrain')
    expect(search.attributes('placeholder')).toMatch(/terrain/i)
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '49 matches',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(false)

    await search.setValue('woods')
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '3 matches',
    )
    expect(rowLabels(wrapper)).toEqual(['Woods', 'Light Woods', 'Stream-Woods'])
    expect(loadTerrainChartPreferences()).toEqual(preferences)
    expect(surfacePanel.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(true)

    await surfacePanel.find('[data-test="terrain-chart-search-clear"]').trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(rows(wrapper)).toHaveLength(49)
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '49 matches',
    )
    expect(loadTerrainChartPreferences()).toEqual(preferences)
  })

  it('shows a no-match state with hidden-chart hints that enable the chart on click', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const search = surfacePanel.find('[data-test="terrain-chart-search"]')

    await search.setValue('jungle')

    expect(rows(wrapper)).toHaveLength(0)
    const empty = surfacePanel.find('[data-test="terrain-chart-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toMatch(/no terrain matches/i)
    expect(empty.text()).toContain('jungle')
    const storedBefore = localStorage.getItem(TERRAIN_CHART_PREFERENCES_STORAGE_KEY)
    expect(storedBefore).toBeNull()

    const enableG = surfacePanel.find('[data-test="terrain-chart-enable-chart-G"]')
    expect(enableG.exists()).toBe(true)
    expect(enableG.text()).toContain('G')
    await enableG.trigger('click')

    expect(loadTerrainChartPreferences().pto).toBe(true)
    expect(rows(wrapper)).toHaveLength(2)
    expect(rowLabels(wrapper)).toEqual(['Dense Jungle dmn', 'Light Jungle d'])
    expect(rows(wrapper).every((row) => row.attributes('data-chart-id') === 'G')).toBe(true)
    expect(surfacePanel.find('[data-test="terrain-chart-empty"]').exists()).toBe(false)
    expect((search.element as HTMLInputElement).value).toBe('jungle')
  })

  it('shows hidden-chart hints for the F chart and keeps search when enabling it', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const search = surfacePanel.find('[data-test="terrain-chart-search"]')

    await search.setValue('b9.6')
    expect(rows(wrapper)).toHaveLength(0)
    await surfacePanel.find('[data-test="terrain-chart-enable-chart-F"]').trigger('click')

    expect(loadTerrainChartPreferences().dto).toBe(true)
    expect(rows(wrapper)).toHaveLength(1)
    expect(rows(wrapper)[0]!.attributes('data-terrain-row-id')).toBe('f-hillside-wall-hedge')
    expect((search.element as HTMLInputElement).value).toBe('b9.6')
  })

  it('shows a clear-search control in the no-results state', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const search = surfacePanel.find('[data-test="terrain-chart-search"]')

    await search.setValue('not-a-terrain')
    expect(rows(wrapper)).toHaveLength(0)
    const clear = surfacePanel.find('[data-test="terrain-chart-empty-clear-search"]')
    expect(clear.exists()).toBe(true)

    await clear.trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(rows(wrapper)).toHaveLength(49)
  })
})

describe('TerrainChartSurface — settings popover', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function openSettings(wrapper: ReturnType<typeof mountSurface>['wrapper']) {
    await panel(wrapper).find('[data-test="terrain-chart-settings-trigger"]').trigger('click')
    return panel(wrapper).find('[data-test="terrain-chart-settings-popover"]')
  }

  it('opens and closes the settings dialog with trigger state, Escape, and outside clicks', async () => {
    const { wrapper } = mountSurface()
    const trigger = () => panel(wrapper).find('[data-test="terrain-chart-settings-trigger"]')

    expect(trigger().attributes('aria-haspopup')).toBe('dialog')
    expect(trigger().attributes('aria-expanded')).toBe('false')
    expect(trigger().classes()).not.toContain('bg-muted')

    const popover = await openSettings(wrapper)
    expect(popover.exists()).toBe(true)
    expect(trigger().attributes('aria-expanded')).toBe('true')
    expect(trigger().classes()).toContain('bg-muted')
    const dialog = panel(wrapper).find('[role="dialog"][data-test="terrain-chart-settings-popover"]')
    expect(dialog.exists()).toBe(true)
    expect(dialog.attributes('aria-label')).toBe('Terrain Effects Chart settings')
    expect(dialog.classes()).toEqual(
      expect.arrayContaining(['absolute', 'overflow-y-auto']),
    )
    expect(dialog.classes().some((name) => name.startsWith('max-h-'))).toBe(true)

    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    })
    document.dispatchEvent(escape)
    await nextTick()
    expect(escape.defaultPrevented).toBe(true)
    expect(panel(wrapper).find('[data-test="terrain-chart-settings-popover"]').exists()).toBe(
      false,
    )
    expect(trigger().attributes('aria-expanded')).toBe('false')

    await openSettings(wrapper)
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(panel(wrapper).find('[data-test="terrain-chart-settings-popover"]').exists()).toBe(
      false,
    )

    await openSettings(wrapper)
    await panel(wrapper)
      .find('[data-terrain-column-checkbox="truck"]')
      .trigger('change')
    expect(panel(wrapper).find('[data-test="terrain-chart-settings-popover"]').exists()).toBe(
      true,
    )
  })

  it('groups columns by the official chart groups with Terrain fixed and defaults reflected', async () => {
    const { wrapper } = mountSurface()
    const popover = await openSettings(wrapper)

    const groups = popover.findAll('[data-terrain-column-group]')
    expect(groups.map((group) => group.attributes('data-terrain-column-group'))).toEqual([
      'identity',
      'fire',
      'mf',
      'mp',
      'misc',
    ])
    expect(groups.map((group) => group.find('p').text())).toEqual([
      'Identity',
      'Fire-LOS',
      'MF Entrance Costs',
      'MP Entrance Costs',
      'Miscellaneous',
    ])

    const terrain = popover.find('[data-terrain-column-checkbox="terrain"]')
    expect((terrain.element as HTMLInputElement).checked).toBe(true)
    expect(terrain.attributes('disabled')).toBeDefined()
    expect(
      (
        popover.find('[data-terrain-column-checkbox="kindle"]').element as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      (
        popover.find('[data-terrain-column-checkbox="notes"]').element as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      (
        popover.find('[data-terrain-column-checkbox="truck"]').element as HTMLInputElement
      ).checked,
    ).toBe(true)

    const buttons = popover.findAll('button')
    expect(buttons.every((button) => button.classes().some((name) => name === 'h-7' || name === 'min-h-7'))).toBe(true)
  })

  it('toggles a column, saves immediately, and offers show-all-columns', async () => {
    const { wrapper } = mountSurface()
    const popover = await openSettings(wrapper)

    await popover.find('[data-terrain-column-checkbox="truck"]').setValue(false)

    expect(
      panel(wrapper).find('thead th[data-column-id="truck"]').exists(),
    ).toBe(false)
    expect(loadTerrainChartPreferences().hiddenColumns).toEqual(['truck', 'kindle', 'notes'])

    await panel(wrapper).find('[data-test="terrain-chart-show-all-columns"]').trigger('click')
    expect(panel(wrapper).findAll('thead th[data-column-id]')).toHaveLength(16)
    expect(loadTerrainChartPreferences().hiddenColumns).toEqual([])
    expect(
      (
        panel(wrapper).find('[data-terrain-column-checkbox="kindle"]').element as HTMLInputElement
      ).checked,
    ).toBe(true)
  })

  it('resets every preference to defaults from the popover', async () => {
    saveTerrainChartPreferences({
      pto: true,
      dto: true,
      hiddenColumns: ['truck'],
      hiddenRows: ['b-woods'],
    })
    const { wrapper } = mountSurface({ preferences: loadTerrainChartPreferences() })
    const popover = await openSettings(wrapper)

    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="b-woods"]').exists()).toBe(false)

    await popover.find('[data-test="terrain-chart-preferences-reset"]').trigger('click')

    expect(loadTerrainChartPreferences()).toEqual(defaultTerrainChartPreferences())
    expect(panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(rows(wrapper)).toHaveLength(49)
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="b-woods"]').exists()).toBe(true)
    expect(panel(wrapper).find('thead th[data-column-id="truck"]').exists()).toBe(true)
    expect(panel(wrapper).find('thead th[data-column-id="kindle"]').exists()).toBe(false)
    expect(panel(wrapper).find('thead th[data-column-id="notes"]').exists()).toBe(false)
  })

  it('groups rows by chart, toggles individual rows, and filters the row list', async () => {
    const { wrapper } = mountSurface()
    const popover = await openSettings(wrapper)

    expect(
      popover
        .findAll('[data-terrain-row-group]')
        .map((group) => group.attributes('data-terrain-row-group')),
    ).toEqual(['B', 'F', 'G'])
    const woods = popover.find('[data-terrain-row-checkbox="b-woods"]')
    expect((woods.element as HTMLInputElement).checked).toBe(true)

    await woods.setValue(false)
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="b-woods"]').exists()).toBe(false)
    expect(loadTerrainChartPreferences().hiddenRows).toEqual(['b-woods'])
    expect((woods.element as HTMLInputElement).checked).toBe(false)

    await popover.find('[data-test="terrain-chart-row-filter"]').setValue('jungle')
    expect(
      popover
        .findAll('[data-terrain-row-option]')
        .map((option) => option.attributes('data-terrain-row-option')),
    ).toEqual(['g-light-jungle', 'g-dense-jungle'])
    expect(panel(wrapper).find('[data-test="terrain-chart-settings-popover"]').exists()).toBe(true)

    await popover.find('[data-test="terrain-chart-row-filter"]').setValue('not-a-row')
    expect(popover.find('[data-terrain-row-option]').exists()).toBe(false)
    expect(popover.find('[data-test="terrain-chart-row-filter-empty"]').exists()).toBe(true)
  })

  it('selects and clears rows per chart and overall, and resets rows', async () => {
    const { wrapper } = mountSurface()
    const popover = () => panel(wrapper).find('[data-test="terrain-chart-settings-popover"]')
    await openSettings(wrapper)

    await panel(wrapper).find('[data-test="terrain-chart-rows-clear-B"]').trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toHaveLength(49)
    expect(rows(wrapper)).toHaveLength(0)
    expect(panel(wrapper).find('[data-test="terrain-chart-empty"]').text()).toContain(
      'No terrain rows are visible.',
    )
    expect(
      panel(wrapper)
        .find('[data-test="terrain-chart-empty"] [data-test="terrain-chart-empty-show-all-rows"]')
        .exists(),
    ).toBe(true)

    await panel(wrapper).find('[data-test="terrain-chart-rows-select-all-B"]').trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toEqual([])
    expect(rows(wrapper)).toHaveLength(49)

    await panel(wrapper).find('[data-test="terrain-chart-rows-clear-all"]').trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toHaveLength(88)
    expect(rows(wrapper)).toHaveLength(0)

    await panel(wrapper).find('[data-test="terrain-chart-rows-select-all"]').trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toEqual([])
    expect(rows(wrapper)).toHaveLength(49)

    await panel(wrapper).find('[data-terrain-row-checkbox="b-woods"]').setValue(false)
    expect(loadTerrainChartPreferences().hiddenRows).toEqual(['b-woods'])
    await popover().find('[data-test="terrain-chart-rows-reset"]').trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toEqual([])
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="b-woods"]').exists()).toBe(true)

    await panel(wrapper).find('[data-test="terrain-chart-rows-clear-all"]').trigger('click')
    await panel(wrapper)
      .find('[data-test="terrain-chart-empty"] [data-test="terrain-chart-empty-show-all-rows"]')
      .trigger('click')
    expect(loadTerrainChartPreferences().hiddenRows).toEqual([])
    expect(rows(wrapper)).toHaveLength(49)
  })

  it('resets preferences from the empty state when every row is hidden', async () => {
    const preferences: TerrainChartPreferences = {
      ...defaultTerrainChartPreferences(),
      pto: true,
    }
    const { wrapper } = mountSurface({ preferences })
    await openSettings(wrapper)

    await panel(wrapper).find('[data-test="terrain-chart-rows-clear-all"]').trigger('click')
    expect(rows(wrapper)).toHaveLength(0)
    const emptyReset = panel(wrapper).find(
      '[data-test="terrain-chart-empty"] [data-test="terrain-chart-empty-reset"]',
    )
    expect(emptyReset.exists()).toBe(true)

    await emptyReset.trigger('click')

    expect(loadTerrainChartPreferences()).toEqual(defaultTerrainChartPreferences())
    expect(rows(wrapper)).toHaveLength(49)
    expect(panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
  })

  it('normalizes unknown and duplicate stored ids safely', () => {
    localStorage.setItem(
      TERRAIN_CHART_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        pto: true,
        dto: false,
        hiddenColumns: ['terrain', 'unknown-column', 'truck', 'truck'],
        hiddenRows: ['unknown-row', 'b-woods', 'b-woods'],
      }),
    )
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    expect(surfacePanel.find('thead th[data-column-id="terrain"]').exists()).toBe(true)
    expect(surfacePanel.find('thead th[data-column-id="truck"]').exists()).toBe(false)
    expect(surfacePanel.find('tbody tr[data-terrain-row-id="b-woods"]').exists()).toBe(false)
    expect(rowIds(wrapper)).toHaveLength(70)
    expect(rows(wrapper).every((row) => row.attributes('data-chart-id') !== 'F')).toBe(true)
  })
})

describe('TerrainChartSurface — legend, responsive hooks, and transient targets', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('keeps legend and notes collapsed by default and lists active charts when opened', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const legend = surfacePanel.find('[data-test="terrain-chart-legend"]')
    const toggle = legend.find('[data-test="terrain-chart-legend-toggle"]')

    expect(legend.exists()).toBe(true)
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBe('terrain-chart-legend-panel')
    expect(surfacePanel.find('#terrain-chart-legend-panel').exists()).toBe(false)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const legendPanel = surfacePanel.find('#terrain-chart-legend-panel')
    expect(legendPanel.exists()).toBe(true)
    expect(
      legendPanel
        .findAll('[data-test="terrain-chart-legend-chart"]')
        .map((section) => section.attributes('data-chart-id')),
    ).toEqual(['B'])
    expect(legendPanel.text()).toContain(
      'Terrain listed in RED is Concealment Terrain (A12.12).',
    )
    expect(legendPanel.text()).toContain(
      '#. rule number referenced in Chapter B for each terrain type',
    )
    expect(legendPanel.text()).not.toContain('G. PTO TERRAIN:')

    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').trigger('click')
    expect(
      surfacePanel
        .findAll('[data-test="terrain-chart-legend-chart"]')
        .map((section) => section.attributes('data-chart-id')),
    ).toEqual(['B', 'F', 'G'])
    expect(legendPanel.text()).toContain('G.1 PTO TERRAIN:')
    expect(legendPanel.text()).toContain('F. DESERT TERRAIN CHART')
  })

  it('uses component container queries for narrow and wide layouts without viewport breakpoints', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const surface = surfacePanel.find('[data-test="terrain-chart-surface"]')
    const controls = surfacePanel.find('[data-test="terrain-chart-controls"]')

    expect(surface.classes()).toContain('@container/terrain-chart')
    expect(controls.classes()).toEqual(
      expect.arrayContaining([
        'flex-col',
        '@min-[560px]/terrain-chart:flex-row',
        '@min-[560px]/terrain-chart:items-center',
      ]),
    )
    const searchWrapper = controls.find('[data-test="terrain-chart-search"]').element
      .parentElement as HTMLElement
    expect(searchWrapper.className).toContain('w-full')
    expect(searchWrapper.className).toContain('@min-[560px]/terrain-chart:flex-1')
    const actions = searchWrapper.nextElementSibling as HTMLElement
    expect(actions.className).toContain('flex-wrap')
    expect(actions.className).toContain('@min-[560px]/terrain-chart:flex-nowrap')

    for (const element of surface.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }
  })

  it('reveals and highlights a target row transiently without changing saved preferences', async () => {
    const saved: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: ['b-woods', 'g-dense-jungle'],
    }
    const { wrapper } = mountSurface({ preferences: saved })
    const store = useTerrainChartStore()
    const search = () => panel(wrapper).find('[data-test="terrain-chart-search"]')
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})

    store.setSearchQuery('zzz')
    await nextTick()
    expect((search().element as HTMLInputElement).value).toBe('zzz')

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()

    expect((search().element as HTMLInputElement).value).toBe('')
    const target = panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-highlighted')).toBe('true')
    expect(target.classes()).toContain('bg-primary/15')
    expect(target.find('[data-test="terrain-chart-badge"]').text()).toBe('G')
    expect(target.find('th[data-column-id="terrain"]').classes()).toContain('bg-muted')
    expect(loadTerrainChartPreferences()).toEqual(saved)
    expect(localStorage.getItem(TERRAIN_CHART_PREFERENCES_STORAGE_KEY)).toBe(
      JSON.stringify(saved),
    )
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'center' })
  })

  it('clears the highlight and transient overrides when the user changes search or settings', async () => {
    const saved: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: ['g-dense-jungle'],
    }
    const { wrapper } = mountSurface({ preferences: saved })
    const store = useTerrainChartStore()
    const search = () => panel(wrapper).find('[data-test="terrain-chart-search"]')
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(
      panel(wrapper)
        .find('tbody tr[data-terrain-row-id="g-dense-jungle"]')
        .attributes('data-highlighted'),
    ).toBe('true')

    await search().setValue('woods')
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
    expect(loadTerrainChartPreferences()).toEqual(saved)

    store.setSearchQuery('')
    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.targetRowId).toBe('g-dense-jungle')

    await panel(wrapper).find('[data-test="terrain-chart-settings-trigger"]').trigger('click')
    await panel(wrapper).find('[data-terrain-column-checkbox="truck"]').trigger('change')
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
    expect(loadTerrainChartPreferences().hiddenColumns).toContain('truck')
  })

  it('replaces the target highlight when a new target row is selected', async () => {
    const saved: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: ['b-woods', 'g-dense-jungle'],
    }
    const { wrapper } = mountSurface({ preferences: saved })
    const store = useTerrainChartStore()
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(scrollSpy).toHaveBeenCalledTimes(1)

    store.setTargetRow('b-woods')
    await nextTick()
    await flushPromises()

    const first = panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]')
    const second = panel(wrapper).find('tbody tr[data-terrain-row-id="b-woods"]')
    expect(first.exists()).toBe(false)
    expect(second.exists()).toBe(true)
    expect(second.attributes('data-highlighted')).toBe('true')
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual(['b-woods'])
    expect(scrollSpy).toHaveBeenCalledTimes(2)
    expect(scrollSpy).toHaveBeenLastCalledWith({ block: 'center' })
    expect(loadTerrainChartPreferences()).toEqual(saved)
  })

  it('applies a target set before the surface opens and clears highlight when closed', async () => {
    const { wrapper, open } = mountSurface({ open: false })
    const store = useTerrainChartStore()
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    expect(scrollSpy).not.toHaveBeenCalled()

    open.value = true
    await nextTick()
    await flushPromises()

    const target = panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-highlighted')).toBe('true')
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'center' })

    open.value = false
    await nextTick()
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
  })

  it('reveals a hidden DTO chart and hidden row transiently and clears highlight on a filter toggle', async () => {
    const saved: TerrainChartPreferences = {
      pto: false,
      dto: false,
      hiddenColumns: ['kindle', 'notes'],
      hiddenRows: ['f-sand'],
    }
    const { wrapper } = mountSurface({ preferences: saved })
    const store = useTerrainChartStore()
    const search = () => panel(wrapper).find('[data-test="terrain-chart-search"]')
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})

    store.setSearchQuery('cactus')
    await nextTick()
    store.setTargetRow('f-sand')
    await nextTick()
    await flushPromises()

    expect((search().element as HTMLInputElement).value).toBe('')
    expect(store.revealChartOverrides).toEqual(['F'])
    expect(store.revealRowOverrides).toEqual(['f-sand'])
    const target = panel(wrapper).find('tbody tr[data-terrain-row-id="f-sand"]')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-chart-id')).toBe('F')
    expect(target.attributes('data-highlighted')).toBe('true')
    expect(target.find('[data-test="terrain-chart-badge"]').text()).toBe('F')
    expect(loadTerrainChartPreferences()).toEqual(saved)
    expect(localStorage.getItem(TERRAIN_CHART_PREFERENCES_STORAGE_KEY)).toBe(
      JSON.stringify(saved),
    )
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'center' })

    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')

    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
    expect(loadTerrainChartPreferences()).toMatchObject({ dto: true })
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="f-sand"]').exists()).toBe(false)
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="f-open-ground"]').exists()).toBe(true)
  })
})
