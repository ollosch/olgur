import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TerrainChartSurface from '@/components/game-data/TerrainChartSurface.vue'
import { useTerrainChartStore } from '@/stores/terrainChart'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

function mountSurface(options: { open?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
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

  it('shows all 16 columns and 52 base-chart rows in one flat alphabetical table', () => {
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
      'kindle',
      'fortifiable',
      'notes',
    ])
    expect(surfacePanel.findAll('thead th[scope="col"]')).toHaveLength(16)
    expect(surfacePanel.findAll('tbody tr')).toHaveLength(52)
    expect(surfacePanel.findAll('tbody tr[data-terrain-row-id]')).toHaveLength(52)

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
    expect(rows(wrapper)).toHaveLength(69)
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
    expect(rows(wrapper)).toHaveLength(91)
    expect(
      panel(wrapper)
        .find('tbody tr[data-terrain-row-id="g-dense-jungle"] [data-test="terrain-chart-badge"]')
        .text(),
    ).toBe('G')

    await dto().trigger('click')
    expect(dto().attributes('aria-pressed')).toBe('false')
    expect(rows(wrapper)).toHaveLength(74)
    expect(
      panel(wrapper).find('tbody tr[data-terrain-row-id="f-open-ground"]').exists(),
    ).toBe(false)
    expect(
      panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]').exists(),
    ).toBe(true)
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

  it('filters terrain rows with the in-tool search and clears without mutating preference toggles', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const search = surfacePanel.find('[data-test="terrain-chart-search"]')

    expect(search.attributes('aria-label')).toBe('Search terrain')
    expect(search.attributes('placeholder')).toMatch(/terrain/i)
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '52 matches',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(false)

    await search.setValue('woods')
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '3 matches',
    )
    expect(rowLabels(wrapper)).toEqual(['Woods', 'Light Woods', 'Stream-Woods'])
    expect(surfacePanel.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(true)

    await surfacePanel.find('[data-test="terrain-chart-search-clear"]').trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(rows(wrapper)).toHaveLength(52)
    expect(surfacePanel.find('[data-test="terrain-chart-match-count"]').text()).toBe(
      '52 matches',
    )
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

    const enableG = surfacePanel.find('[data-test="terrain-chart-enable-chart-G"]')
    expect(enableG.exists()).toBe(true)
    expect(enableG.text()).toContain('G')
    await enableG.trigger('click')

    expect(surfacePanel.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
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

    expect(surfacePanel.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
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
    expect(rows(wrapper)).toHaveLength(52)
  })

  it('resets preference toggles from the no-results empty state', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    await surfacePanel.find('[data-test="terrain-chart-pto-toggle"]').trigger('click')
    await surfacePanel.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await surfacePanel.find('[data-test="terrain-chart-search"]').setValue('not-a-terrain')

    await surfacePanel
      .find('[data-test="terrain-chart-empty"] [data-test="terrain-chart-empty-reset"]')
      .trigger('click')

    expect(surfacePanel.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(surfacePanel.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    await surfacePanel.find('[data-test="terrain-chart-empty-clear-search"]').trigger('click')
    expect(rows(wrapper)).toHaveLength(52)
  })
})

describe('TerrainChartSurface — legend, responsive hooks, and transient targets', () => {
  beforeEach(() => {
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

  it('reveals and highlights a target row transiently without changing preferences', async () => {
    const { wrapper } = mountSurface()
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
    expect(store.revealChartOverrides).toEqual(['G'])
    const target = panel(wrapper).find('tbody tr[data-terrain-row-id="g-dense-jungle"]')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-highlighted')).toBe('true')
    expect(target.classes()).toContain('bg-primary/15')
    expect(target.find('[data-test="terrain-chart-badge"]').text()).toBe('G')
    expect(target.find('th[data-column-id="terrain"]').classes()).toContain('bg-muted')
    expect(panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'center' })
  })

  it('clears the highlight and transient overrides when the user changes search or preferences', async () => {
    const { wrapper } = mountSurface()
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

    store.setSearchQuery('')
    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.targetRowId).toBe('g-dense-jungle')

    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
    expect(panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
  })

  it('replaces the target highlight when a new target row is selected', async () => {
    const { wrapper } = mountSurface()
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
    expect(store.revealRowOverrides).toEqual([])
    expect(scrollSpy).toHaveBeenCalledTimes(2)
    expect(scrollSpy).toHaveBeenLastCalledWith({ block: 'center' })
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

  it('reveals a disabled DTO chart transiently and clears highlight on a filter toggle', async () => {
    const { wrapper } = mountSurface()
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
    expect(store.revealRowOverrides).toEqual([])
    const target = panel(wrapper).find('tbody tr[data-terrain-row-id="f-sand"]')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-chart-id')).toBe('F')
    expect(target.attributes('data-highlighted')).toBe('true')
    expect(target.find('[data-test="terrain-chart-badge"]').text()).toBe('F')
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'center' })

    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')

    expect(store.targetRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.revealRowOverrides).toEqual([])
    expect(panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="f-sand"]').exists()).toBe(true)
    expect(panel(wrapper).find('tbody tr[data-terrain-row-id="f-open-ground"]').exists()).toBe(true)
  })
})
