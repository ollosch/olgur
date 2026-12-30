import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TerrainChartSurface from '@/tools/terrain-chart/components/TerrainChartSurface.vue'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import type { TerrainChartPreferences } from '@/tools/terrain-chart/lib/terrainChartPreferences'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

type SavePreferences = (state: TerrainChartPreferences) => boolean | Promise<boolean>
type UpdatePreferences = (state: TerrainChartPreferences) => void

interface MountOptions {
  open?: boolean
  moduleId?: string | null
  preferences?: TerrainChartPreferences | null
  savePreferences?: SavePreferences | null
  updatePreferences?: UpdatePreferences | null
}

function mountSurface(options: MountOptions = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const open = ref(options.open ?? true)
  const preferences = ref<TerrainChartPreferences | null>(options.preferences ?? null)
  const updatePreferences =
    options.updatePreferences === undefined
      ? vi.fn((state: TerrainChartPreferences) => {
          preferences.value = state
        })
      : options.updatePreferences
  const wrapper = mount(
    defineComponent({
      components: { TerrainChartSurface },
      setup: () => ({ open, preferences, options, updatePreferences }),
      template: `
        <TerrainChartSurface
          :open="open"
          :module-id="options.moduleId ?? null"
          :preferences="preferences"
          :save-preferences="options.savePreferences ?? null"
          :update-preferences="updatePreferences"
          @close="open = false"
        />
      `,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  return { wrapper, open, preferences, updatePreferences, pinia }
}

type Wrapper = ReturnType<typeof mountSurface>['wrapper']

function panel(wrapper: Wrapper) {
  return wrapper.find('[data-test="terrain-chart-panel"]')
}

function rows(wrapper: Wrapper) {
  return panel(wrapper).findAll('[data-test="terrain-chart-row"]')
}

function rowIds(wrapper: Wrapper) {
  return rows(wrapper).map((row) => row.attributes('data-terrain-row-id'))
}

function rowLabels(wrapper: Wrapper) {
  return rows(wrapper).map((row) => row.find('[data-test="terrain-chart-label"]').text())
}

function rowById(wrapper: Wrapper, id: string) {
  return panel(wrapper).find(`[data-test="terrain-chart-row"][data-terrain-row-id="${id}"]`)
}

async function selectRow(wrapper: Wrapper, id: string) {
  await rowById(wrapper, id).find('[data-test="terrain-chart-row-select"]').trigger('click')
}

describe('TerrainChartSurface — master/detail layout', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders inside the shared tool panel with fixed controls and a master/detail layout', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    expect(surfacePanel.exists()).toBe(true)
    expect(surfacePanel.attributes('data-tool')).toBe('terrain-chart')
    const title = surfacePanel.find('[data-test="terrain-chart-panel-title"]')
    expect(title.text()).toBe('TEC')
    expect(title.attributes('title')).toBe('Terrain Effects Chart')
    expect(title.attributes('aria-label')).toBe('Terrain Effects Chart')

    const surface = surfacePanel.find('[data-test="terrain-chart-surface"]')
    expect(surface.exists()).toBe(true)
    expect(surface.classes()).toContain('@container/terrain-chart')
    expect(surfacePanel.find('[data-test="terrain-chart-controls"]').classes()).toContain(
      'shrink-0',
    )
    const layout = surfacePanel.find('[data-test="terrain-chart-layout"]')
    expect(layout.exists()).toBe(true)
    expect(layout.classes()).toEqual(
      expect.arrayContaining([
        'flex',
        'min-h-0',
        'flex-1',
        'flex-col',
        '@min-[560px]/terrain-chart:flex-row',
      ]),
    )
    expect(surfacePanel.find('[data-test="terrain-chart-list-pane"]').exists()).toBe(true)
    expect(surfacePanel.find('[data-test="terrain-chart-list"]').classes()).toEqual(
      expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']),
    )
    expect(surfacePanel.find('[data-test="terrain-chart-detail-pane"]').exists()).toBe(true)
    await selectRow(wrapper, 'b-woods')
    expect(
      surfacePanel.find('[data-test="terrain-chart-detail-scroll"]').classes(),
    ).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']))
  })

  it('merges the title, search, filters, actions, and pin/close into one TEC toolbar', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const header = surfacePanel.find('[data-test="terrain-chart-panel-header"]')

    expect(header.exists()).toBe(true)
    const title = header.find('[data-test="terrain-chart-panel-title"]')
    expect(title.text()).toBe('TEC')
    expect(title.attributes('title')).toBe('Terrain Effects Chart')
    expect(title.attributes('aria-label')).toBe('Terrain Effects Chart')
    const reset = header.find('[data-test="terrain-chart-reset"]')
    expect(reset.text()).toBe('Reset')
    expect(reset.attributes('title')).toBe('Reset')
    expect(reset.attributes('aria-label')).toBe('Reset terrain preferences to defaults')
    expect(header.find('[data-test="terrain-chart-controls"]').exists()).toBe(true)
    expect(header.find('[data-test="terrain-chart-search"]').exists()).toBe(true)
    for (const hook of [
      'terrain-chart-pto-toggle',
      'terrain-chart-dto-toggle',
      'terrain-chart-reset',
      'terrain-chart-save',
      'terrain-chart-panel-pin',
      'terrain-chart-panel-close',
    ]) {
      expect(header.find(`[data-test="${hook}"]`).exists()).toBe(true)
    }
    expect(header.classes()).toContain('flex-wrap')
    expect(header.find('[data-test="terrain-chart-panel-title"]').classes()).toContain(
      'truncate',
    )
    const titleWrapper = title.element.parentElement
    expect(titleWrapper?.classList.contains('flex-1')).toBe(false)
    expect(titleWrapper?.classList.contains('shrink')).toBe(true)
    const controlsWrapper =
      header.find('[data-test="terrain-chart-controls"]').element.parentElement
    expect(controlsWrapper?.classList.contains('flex-1')).toBe(true)
    expect(header.find('[data-test="terrain-chart-panel-controls"]').classes()).toContain(
      'shrink-0',
    )
    expect(surfacePanel.findAll('[data-test="terrain-chart-panel-header"]')).toHaveLength(1)
  })

  it('keeps the TEC title accessible and pin/close reachable at a narrow docked width', () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    const { wrapper } = mountSurface()
    const header = panel(wrapper).find('[data-test="terrain-chart-panel-header"]')

    expect(header.exists()).toBe(true)
    const title = header.find('[data-test="terrain-chart-panel-title"]')
    expect(title.text()).toBe('TEC')
    expect(title.attributes('title')).toBe('Terrain Effects Chart')
    expect(title.attributes('aria-label')).toBe('Terrain Effects Chart')
    expect(title.classes()).toContain('truncate')
    expect(header.find('[data-test="terrain-chart-panel-controls"]').classes()).toContain(
      'shrink-0',
    )
    for (const control of ['terrain-chart-panel-pin', 'terrain-chart-panel-close']) {
      expect(header.find(`[data-test="${control}"]`).classes()).toEqual(
        expect.arrayContaining(['h-6', 'w-6']),
      )
    }
  })

  it('removes the table surface and column selector remnants', () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)

    expect(surfacePanel.find('table').exists()).toBe(false)
    expect(surfacePanel.find('thead').exists()).toBe(false)
    expect(surfacePanel.find('tbody').exists()).toBe(false)
    expect(surfacePanel.find('[data-test="terrain-chart-table"]').exists()).toBe(false)
    expect(surfacePanel.find('[data-test="terrain-chart-table-scroll"]').exists()).toBe(false)
    expect(surfacePanel.find('[data-column-id]').exists()).toBe(false)
    expect(surfacePanel.find('[data-sop-settings-trigger]').exists()).toBe(false)
    for (const element of surfacePanel.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/overflow-x-auto/)
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }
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

  it('switches between the list and detail panes on narrow containers and back again', async () => {
    const { wrapper } = mountSurface()
    const surfacePanel = panel(wrapper)
    const store = useTerrainChartStore()
    const listPane = () => surfacePanel.find('[data-test="terrain-chart-list-pane"]')
    const detailPane = () => surfacePanel.find('[data-test="terrain-chart-detail-pane"]')

    expect(listPane().classes()).toContain('flex')
    expect(listPane().classes()).not.toContain('hidden')
    expect(detailPane().classes()).toContain('hidden')
    expect(detailPane().classes()).toContain('@min-[560px]/terrain-chart:flex')
    expect(surfacePanel.find('[data-test="terrain-chart-detail-empty"]').exists()).toBe(true)

    await selectRow(wrapper, 'b-woods')

    expect(store.selectedRowId).toBe('b-woods')
    expect(listPane().classes()).toContain('hidden')
    expect(listPane().classes()).toContain('@min-[560px]/terrain-chart:flex')
    expect(detailPane().classes()).toContain('flex')
    expect(detailPane().classes()).not.toContain('hidden')
    const selected = rowById(wrapper, 'b-woods')
    expect(selected.attributes('aria-current')).toBe('true')
    expect(selected.attributes('data-selected')).toBe('true')
    expect(selected.classes()).toContain('bg-primary/15')

    const back = surfacePanel.find('[data-test="terrain-chart-back"]')
    expect(back.exists()).toBe(true)
    expect(back.classes()).toContain('@min-[560px]/terrain-chart:hidden')
    await back.trigger('click')

    expect(store.selectedRowId).toBeNull()
    expect(listPane().classes()).toContain('flex')
    expect(listPane().classes()).not.toContain('hidden')
    expect(detailPane().classes()).toContain('hidden')
    expect(rowById(wrapper, 'b-woods').attributes('aria-current')).toBeUndefined()
  })
})

describe('TerrainChartSurface — terrain list, bookmarks, filters, and search', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('lists the 52 base-chart rows alphabetically with chart badges', () => {
    const { wrapper } = mountSurface()

    expect(rows(wrapper)).toHaveLength(52)
    expect(rowIds(wrapper)[0]).toBe('b-bocage')
    expect(rowIds(wrapper)[51]).toBe('b-wrecked-rail-cars')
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
    expect(rows(wrapper)[0]!.find('[data-test="terrain-chart-badge"]').attributes('title')).toBe(
      'B. TERRAIN CHART',
    )
  })

  it('orders bookmarked rows first alphabetically, then remaining eligible rows', () => {
    const { wrapper } = mountSurface({
      preferences: { pto: false, dto: false, bookmarks: ['b-woods', 'b-open-ground'] },
    })

    expect(rowIds(wrapper).slice(0, 4)).toEqual([
      'b-open-ground',
      'b-woods',
      'b-bocage',
      'b-bridge',
    ])
    expect(rows(wrapper).slice(0, 2).every((row) => row.attributes('data-bookmarked') === 'true')).toBe(
      true,
    )
  })

  it('toggles DTO and PTO immediately through the preferences adapter', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const surface = () => panel(wrapper)
    const dto = () => surface().find('[data-test="terrain-chart-dto-toggle"]')
    const pto = () => surface().find('[data-test="terrain-chart-pto-toggle"]')

    expect(dto().attributes('aria-pressed')).toBe('false')
    expect(pto().attributes('aria-pressed')).toBe('false')

    await dto().trigger('click')
    expect(dto().attributes('aria-pressed')).toBe('true')
    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: true,
      bookmarks: [],
    })
    expect(rows(wrapper)).toHaveLength(69)
    const dtoIds = rowIds(wrapper)
    expect(dtoIds.indexOf('b-open-ground')).toBeLessThan(dtoIds.indexOf('f-open-ground'))
    expect(
      rowById(wrapper, 'f-open-ground').find('[data-test="terrain-chart-badge"]').text(),
    ).toBe('F')

    await pto().trigger('click')
    expect(pto().attributes('aria-pressed')).toBe('true')
    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: true,
      dto: true,
      bookmarks: [],
    })
    expect(rows(wrapper)).toHaveLength(91)
    expect(
      rowById(wrapper, 'g-dense-jungle').find('[data-test="terrain-chart-badge"]').text(),
    ).toBe('G')

    await dto().trigger('click')
    expect(dto().attributes('aria-pressed')).toBe('false')
    expect(rows(wrapper)).toHaveLength(74)
    expect(rowById(wrapper, 'f-open-ground').exists()).toBe(false)
    expect(rowById(wrapper, 'g-dense-jungle').exists()).toBe(true)
  })

  it('toggles bookmarks from the list and reorders rows without selecting them', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const store = useTerrainChartStore()

    const woods = rowById(wrapper, 'b-woods')
    const bookmark = woods.find('[data-test="terrain-chart-bookmark"]')
    expect(bookmark.attributes('aria-pressed')).toBe('false')
    expect(bookmark.attributes('aria-label')).toBe('Bookmark Woods')

    await bookmark.trigger('click')

    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: ['b-woods'],
    })
    expect(rowIds(wrapper)[0]).toBe('b-woods')
    expect(store.selectedRowId).toBeNull()
    const updatedBookmark = rowById(wrapper, 'b-woods').find(
      '[data-test="terrain-chart-bookmark"]',
    )
    expect(updatedBookmark.attributes('aria-pressed')).toBe('true')
    expect(updatedBookmark.attributes('aria-label')).toBe('Remove bookmark from Woods')

    await rowById(wrapper, 'b-woods')
      .find('[data-test="terrain-chart-bookmark"]')
      .trigger('click')
    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(rowIds(wrapper)[0]).toBe('b-bocage')
  })

  it('styles concealment labels red and rally-DRM labels underlined', () => {
    const { wrapper } = mountSurface()
    const label = (id: string) => rowById(wrapper, id).find('[data-test="terrain-chart-label"]')

    expect(label('b-woods').classes()).toEqual(
      expect.arrayContaining(['text-red-400', 'underline']),
    )
    expect(label('b-brush').classes()).toContain('text-red-400')
    expect(label('b-brush').classes()).not.toContain('underline')
    expect(label('b-entrenchment-trench').classes()).toContain('underline')
    expect(label('b-entrenchment-trench').classes()).not.toContain('text-red-400')
  })

  it('filters terrain rows with the in-tool search and clears without mutating preferences', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const surface = panel(wrapper)
    const search = surface.find('[data-test="terrain-chart-search"]')

    expect(search.attributes('aria-label')).toBe('Search terrain')
    expect(search.attributes('placeholder')).toMatch(/terrain/i)
    expect(surface.find('[data-test="terrain-chart-match-count"]').text()).toBe('52 matches')
    expect(surface.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(false)

    await search.setValue('woods')
    expect(surface.find('[data-test="terrain-chart-match-count"]').text()).toBe('3 matches')
    expect(rowLabels(wrapper)).toEqual(['Woods', 'Light Woods', 'Stream-Woods'])
    expect(updatePreferences).not.toHaveBeenCalled()
    expect(surface.find('[data-test="terrain-chart-search-clear"]').exists()).toBe(true)

    await surface.find('[data-test="terrain-chart-search-clear"]').trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(rows(wrapper)).toHaveLength(52)
    expect(surface.find('[data-test="terrain-chart-match-count"]').text()).toBe('52 matches')
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('shows no-match states with hidden-chart hints that enable the chart on click', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const surface = panel(wrapper)
    const search = surface.find('[data-test="terrain-chart-search"]')

    await search.setValue('jungle')

    expect(rows(wrapper)).toHaveLength(0)
    const empty = surface.find('[data-test="terrain-chart-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toMatch(/no terrain matches/i)
    expect(empty.text()).toContain('jungle')

    const enableG = surface.find('[data-test="terrain-chart-enable-chart-G"]')
    expect(enableG.exists()).toBe(true)
    expect(enableG.text()).toContain('G')
    await enableG.trigger('click')

    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: true,
      dto: false,
      bookmarks: [],
    })
    expect(surface.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(rows(wrapper)).toHaveLength(2)
    expect(rowLabels(wrapper)).toEqual(['Dense Jungle dmn', 'Light Jungle d'])
    expect(rows(wrapper).every((row) => row.attributes('data-chart-id') === 'G')).toBe(true)
    expect(surface.find('[data-test="terrain-chart-empty"]').exists()).toBe(false)
    expect((search.element as HTMLInputElement).value).toBe('jungle')
  })

  it('shows hidden-chart hints for the F chart and keeps the search when enabling it', async () => {
    const { wrapper } = mountSurface()
    const surface = panel(wrapper)
    const search = surface.find('[data-test="terrain-chart-search"]')

    await search.setValue('b9.6')
    expect(rows(wrapper)).toHaveLength(0)
    await surface.find('[data-test="terrain-chart-enable-chart-F"]').trigger('click')

    expect(surface.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(rows(wrapper)).toHaveLength(1)
    expect(rowIds(wrapper)[0]).toBe('f-hillside-wall-hedge')
    expect((search.element as HTMLInputElement).value).toBe('b9.6')
  })

  it('offers clear search and reset actions in the no-results state', async () => {
    const { wrapper, updatePreferences } = mountSurface({
      preferences: { pto: true, dto: true, bookmarks: ['b-woods'] },
    })
    const surface = panel(wrapper)
    const search = surface.find('[data-test="terrain-chart-search"]')

    await search.setValue('not-a-terrain')
    expect(rows(wrapper)).toHaveLength(0)

    const clear = surface.find('[data-test="terrain-chart-empty-clear-search"]')
    expect(clear.exists()).toBe(true)
    await clear.trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(rows(wrapper)).toHaveLength(91)

    await surface.find('[data-test="terrain-chart-pto-toggle"]').trigger('click')
    await surface.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await search.setValue('not-a-terrain')
    const emptyReset = surface.find(
      '[data-test="terrain-chart-empty"] [data-test="terrain-chart-empty-reset"]',
    )
    expect(emptyReset.text()).toBe('Reset')
    expect(emptyReset.attributes('title')).toBe('Reset')
    expect(emptyReset.attributes('aria-label')).toBe('Reset terrain preferences to defaults')
    await emptyReset.trigger('click')

    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(surface.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(surface.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    await surface.find('[data-test="terrain-chart-empty-clear-search"]').trigger('click')
    expect(rows(wrapper)).toHaveLength(52)
  })
})

describe('TerrainChartSurface — terrain detail', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('shows the selected terrain identity and canonical grouped fields', async () => {
    const { wrapper } = mountSurface({ moduleId: 'core' })
    await selectRow(wrapper, 'b-woods')
    const detail = panel(wrapper).find('[data-test="terrain-chart-detail"]')

    expect(detail.exists()).toBe(true)
    const badge = detail.find('[data-test="terrain-chart-detail-badge"]')
    expect(badge.text()).toBe('B')
    expect(badge.attributes('title')).toBe('B. TERRAIN CHART')
    const label = detail.find('[data-test="terrain-chart-detail-label"]')
    expect(label.text()).toBe('Woods')
    expect(label.classes()).toEqual(expect.arrayContaining(['text-red-400', 'underline']))
    expect(label.classes()).toContain('whitespace-pre-line')

    const groups = detail.findAll('[data-test="terrain-chart-group"]')
    expect(groups.map((group) => group.attributes('data-group-id'))).toEqual([
      'identity',
      'fire',
      'mf',
      'mp',
      'misc',
    ])
    expect(groups.map((group) => group.find('h4').text())).toEqual([
      'Identity',
      'Fire/LOS',
      'MF Entrance Costs',
      'MP Entrance Costs',
      'Miscellaneous/Notes',
    ])

    const labelsFor = (groupId: string) =>
      detail
        .findAll(
          `[data-test="terrain-chart-group"][data-group-id="${groupId}"] [data-test="terrain-chart-field"] dt`,
        )
        .map((labelElement) => labelElement.text())
    const valuesFor = (groupId: string) =>
      detail
        .findAll(
          `[data-test="terrain-chart-group"][data-group-id="${groupId}"] [data-test="terrain-chart-field"] dd`,
        )
        .map((valueElement) => valueElement.text())

    expect(labelsFor('identity')).toEqual(['Rule#', 'Terrain', 'Example'])
    expect(valuesFor('identity')[1]).toBe('Woods')
    expect(valuesFor('identity')[2]).toBe('1C9')
    const terrainValue = detail.find('[data-test="terrain-chart-field"][data-field-id="terrain"] dd')
    expect(terrainValue.classes()).toContain('whitespace-pre-line')
    const ruleContent = detail.find('[data-test="terrain-chart-detail-rule"]')
    expect(ruleContent.exists()).toBe(true)
    expect(ruleContent.attributes('data-rule-context')).toBe('core')
    const ruleLink = ruleContent.find('a[data-rule-number="B.13"]')
    expect(ruleLink.exists()).toBe(true)
    expect(detail.find('[data-test="terrain-chart-detail-example"]').text()).toBe('1C9')

    expect(labelsFor('fire')).toEqual(['LOS Obstacle/Hindrance', 'TEM/Indirect†'])
    expect(valuesFor('fire')).toEqual(['Level-One', '+1/-1'])
    expect(labelsFor('mf')).toEqual(['Infantry', 'Cavalry', 'Horse Drawn'])
    expect(valuesFor('mf')).toEqual(['2 R', '4 C R', 'ALL B R'])
    expect(labelsFor('mp')).toEqual([
      'Motorcycle',
      'Armored Car',
      'Fully Tracked',
      'Halftrack',
      'Truck',
    ])
    expect(labelsFor('misc')).toEqual(['Kindle #/Spread #', 'Fortifiable', 'Notes'])
  })

  it('renders crossRef, chapter-prefixed Rule# links, flags, multi-line values, and omits empty fields', async () => {
    const { wrapper } = mountSurface({
      moduleId: 'core',
      preferences: { pto: false, dto: true, bookmarks: [] },
    })
    await selectRow(wrapper, 'f-hillside-wall-hedge')
    const detail = panel(wrapper).find('[data-test="terrain-chart-detail"]')

    expect(detail.find('[data-test="terrain-chart-detail-label"]').text()).toBe(
      'Hillside Wall/Hedge',
    )
    expect(detail.find('[data-test="terrain-chart-detail-cross-ref"]').text()).toBe('(B9.6)')
    expect(
      detail.find('[data-test="terrain-chart-detail-rule"] a[data-rule-number="F.10"]').exists(),
    ).toBe(true)

    const example = detail.find('[data-test="terrain-chart-detail-example"]')
    expect(example.classes()).toContain('whitespace-pre-line')
    expect(example.element.textContent).toContain('\n')
    const temValue = detail
      .find('[data-test="terrain-chart-field"][data-field-id="tem"] dd')
    expect(temValue.classes()).toContain('whitespace-pre-line')
    expect(temValue.element.textContent).toContain('\n')

    await selectRow(wrapper, 'b-wreck')
    expect(
      panel(wrapper)
        .find('[data-test="terrain-chart-detail-rule"] a[data-rule-number="D.10"]')
        .exists(),
    ).toBe(true)

    await selectRow(wrapper, 'b-wall')
    const wallDetail = panel(wrapper).find('[data-test="terrain-chart-detail"]')
    expect(
      wallDetail.find('[data-test="terrain-chart-field"][data-field-id="notes"]').exists(),
    ).toBe(false)
    expect(
      wallDetail.find('[data-test="terrain-chart-field"][data-field-id="kindle"]').exists(),
    ).toBe(true)
  })

  it('shows canonical multi-line Terrain cells for B32 Railroads and Prepared Fire Zone', async () => {
    const { wrapper } = mountSurface({ moduleId: 'core' })

    await selectRow(wrapper, 'b-railroads-glrr')
    const railroadsTerrain = panel(wrapper).find(
      '[data-test="terrain-chart-field"][data-field-id="terrain"] dd',
    )
    expect(railroadsTerrain.classes()).toContain('whitespace-pre-line')
    expect(railroadsTerrain.element.textContent).toBe('RR p\nGLRR')

    await selectRow(wrapper, 'b-prepared-fire-zone')
    const pfzTerrain = panel(wrapper).find(
      '[data-test="terrain-chart-field"][data-field-id="terrain"] dd',
    )
    expect(pfzTerrain.element.textContent).toBe(
      'Prepared Fire Zone\nPFZ Vineyard\nPFZ Open Ground',
    )
  })

  it('toggles a bookmark from both the detail and the list', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    await selectRow(wrapper, 'b-woods')
    const detail = () => panel(wrapper).find('[data-test="terrain-chart-detail"]')
    const detailBookmark = () => detail().find('[data-test="terrain-chart-detail-bookmark"]')

    expect(detailBookmark().attributes('aria-pressed')).toBe('false')
    expect(detailBookmark().attributes('aria-label')).toBe('Bookmark Woods')

    await detailBookmark().trigger('click')

    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: ['b-woods'],
    })
    expect(detailBookmark().attributes('aria-pressed')).toBe('true')
    expect(detailBookmark().attributes('aria-label')).toBe('Remove bookmark from Woods')
    expect(rowIds(wrapper)[0]).toBe('b-woods')
    expect(rowById(wrapper, 'b-woods').attributes('data-bookmarked')).toBe('true')

    await rowById(wrapper, 'b-woods')
      .find('[data-test="terrain-chart-bookmark"]')
      .trigger('click')
    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(detailBookmark().attributes('aria-pressed')).toBe('false')
  })

  it('shows an empty detail message on wide containers until a terrain is selected', () => {
    const { wrapper } = mountSurface()
    const detailPane = panel(wrapper).find('[data-test="terrain-chart-detail-pane"]')
    expect(detailPane.find('[data-test="terrain-chart-detail-empty"]').text()).toContain(
      'Select a terrain',
    )
    expect(detailPane.find('[data-test="terrain-chart-detail"]').exists()).toBe(false)
  })
})

describe('TerrainChartSurface — saving, resetting, legend, and container hooks', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('disables Save with an offline/signed-out explanation when no adapter is supplied', () => {
    const { wrapper } = mountSurface()
    const save = panel(wrapper).find('[data-test="terrain-chart-save"]')
    const reset = panel(wrapper).find('[data-test="terrain-chart-reset"]')

    expect(save.attributes('disabled')).toBeDefined()
    expect(save.attributes('title')).toBe('Available when signed in and online')
    expect(reset.attributes('disabled')).toBeUndefined()
  })

  it('saves the working preferences through the adapter and reports success', async () => {
    const savePreferences = vi.fn().mockResolvedValue(true)
    const { wrapper } = mountSurface({ savePreferences })

    await panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').trigger('click')
    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await rowById(wrapper, 'b-woods')
      .find('[data-test="terrain-chart-bookmark"]')
      .trigger('click')
    await panel(wrapper).find('[data-test="terrain-chart-save"]').trigger('click')
    await flushPromises()

    expect(savePreferences).toHaveBeenCalledTimes(1)
    expect(savePreferences).toHaveBeenCalledWith({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(mockToastSuccess).toHaveBeenCalledTimes(1)
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('reports save failures when the adapter returns false or rejects', async () => {
    const falseSave = vi.fn().mockResolvedValue(false)
    const first = mountSurface({ savePreferences: falseSave })
    await panel(first.wrapper).find('[data-test="terrain-chart-save"]').trigger('click')
    await flushPromises()
    expect(falseSave).toHaveBeenCalledTimes(1)
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(mockToastError).toHaveBeenCalledTimes(1)
    first.wrapper.unmount()

    mockToastError.mockReset()
    const rejectingSave = vi.fn().mockRejectedValue(new Error('offline'))
    const second = mountSurface({ savePreferences: rejectingSave })
    await panel(second.wrapper).find('[data-test="terrain-chart-save"]').trigger('click')
    await flushPromises()
    expect(rejectingSave).toHaveBeenCalledTimes(1)
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(mockToastError).toHaveBeenCalledTimes(1)
  })

  it('shows a saving state while the adapter is pending', async () => {
    let resolveSave: (value: boolean) => void = () => {}
    const savePreferences = vi.fn(
      () => new Promise<boolean>((resolve) => { resolveSave = resolve }),
    )
    const { wrapper } = mountSurface({ savePreferences })
    const save = () => panel(wrapper).find('[data-test="terrain-chart-save"]')

    await save().trigger('click')
    await nextTick()
    expect(save().attributes('disabled')).toBeDefined()
    expect(save().text()).toBe('Saving…')

    resolveSave(true)
    await flushPromises()
    expect(save().attributes('disabled')).toBeUndefined()
    expect(save().text()).toBe('Save')
  })

  it('resets preferences to defaults through the adapter without saving', async () => {
    const savePreferences = vi.fn().mockResolvedValue(true)
    const { wrapper, updatePreferences } = mountSurface({
      preferences: { pto: true, dto: true, bookmarks: ['b-woods'] },
      savePreferences,
    })

    expect(rows(wrapper)).toHaveLength(91)
    expect(rowIds(wrapper)[0]).toBe('b-woods')
    await panel(wrapper).find('[data-test="terrain-chart-reset"]').trigger('click')
    await nextTick()

    expect(updatePreferences).toHaveBeenLastCalledWith({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(rows(wrapper)).toHaveLength(52)
    expect(rowIds(wrapper)[0]).toBe('b-bocage')
    expect(savePreferences).not.toHaveBeenCalled()
  })

  it('keeps legend and notes collapsed by default and lists active charts when opened', async () => {
    const { wrapper } = mountSurface()
    const surface = panel(wrapper)
    const legend = surface.find('[data-test="terrain-chart-legend"]')
    const toggle = legend.find('[data-test="terrain-chart-legend-toggle"]')

    expect(legend.exists()).toBe(true)
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBe('terrain-chart-legend-panel')
    expect(surface.find('#terrain-chart-legend-panel').exists()).toBe(false)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const legendPanel = surface.find('#terrain-chart-legend-panel')
    expect(legendPanel.exists()).toBe(true)
    expect(
      legendPanel
        .findAll('[data-test="terrain-chart-legend-chart"]')
        .map((section) => section.attributes('data-chart-id')),
    ).toEqual(['B'])
    expect(legendPanel.text()).toContain(
      'Terrain listed in RED is Concealment Terrain (A12.12).',
    )
    expect(legendPanel.text()).not.toContain('G.1 PTO TERRAIN:')

    await panel(wrapper).find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await panel(wrapper).find('[data-test="terrain-chart-pto-toggle"]').trigger('click')
    expect(
      surface
        .findAll('[data-test="terrain-chart-legend-chart"]')
        .map((section) => section.attributes('data-chart-id')),
    ).toEqual(['B', 'F', 'G'])
    expect(legendPanel.text()).toContain('G.1 PTO TERRAIN:')
    expect(legendPanel.text()).toContain('F. DESERT TERRAIN CHART')
  })

  it('uses component container queries for narrow and wide layouts without viewport breakpoints', () => {
    const { wrapper } = mountSurface()
    const surface = panel(wrapper).find('[data-test="terrain-chart-surface"]')
    const controls = panel(wrapper).find('[data-test="terrain-chart-controls"]')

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
})

describe('TerrainChartSurface — transient Super Search targets', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('selects and reveals a disabled-chart target without changing working preferences', async () => {
    const { wrapper, updatePreferences, preferences } = mountSurface({
      preferences: { pto: false, dto: false, bookmarks: [] },
    })
    const store = useTerrainChartStore()
    const surface = panel(wrapper)

    store.setSearchQuery('zzz')
    await nextTick()
    expect((surface.find('[data-test="terrain-chart-search"]').element as HTMLInputElement).value).toBe(
      'zzz',
    )

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()

    expect((surface.find('[data-test="terrain-chart-search"]').element as HTMLInputElement).value).toBe(
      '',
    )
    expect(store.selectedRowId).toBe('g-dense-jungle')
    expect(store.revealChartOverrides).toEqual(['G'])
    expect(updatePreferences).not.toHaveBeenCalled()
    expect(preferences.value).toEqual({ pto: false, dto: false, bookmarks: [] })
    expect(surface.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )

    const target = rowById(wrapper, 'g-dense-jungle')
    expect(target.exists()).toBe(true)
    expect(target.attributes('data-selected')).toBe('true')
    expect(target.attributes('aria-current')).toBe('true')
    expect(target.find('[data-test="terrain-chart-badge"]').text()).toBe('G')
    expect(surface.find('[data-test="terrain-chart-detail-label"]').text()).toBe(
      'Dense Jungle dmn',
    )
    expect(surface.find('[data-test="terrain-chart-detail-badge"]').text()).toBe('G')
    expect(surface.find('[data-test="terrain-chart-list-pane"]').classes()).toContain('hidden')
    expect(surface.find('[data-test="terrain-chart-detail-pane"]').classes()).toContain('flex')
  })

  it('replaces the target and its transient reveal when a new target is selected', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const store = useTerrainChartStore()

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.revealChartOverrides).toEqual(['G'])

    store.setTargetRow('f-sand')
    await nextTick()
    await flushPromises()

    expect(store.selectedRowId).toBe('f-sand')
    expect(store.revealChartOverrides).toEqual(['F'])
    expect(rowById(wrapper, 'f-sand').attributes('data-selected')).toBe('true')
    expect(rowById(wrapper, 'g-dense-jungle').exists()).toBe(false)
    expect(panel(wrapper).find('[data-test="terrain-chart-detail-label"]').text()).toBe('Sand')
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('applies a target set before the surface opens and clears it on close', async () => {
    const { wrapper, open } = mountSurface({ open: false })
    const store = useTerrainChartStore()

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    expect(store.revealChartOverrides).toEqual([])

    open.value = true
    await nextTick()
    await flushPromises()

    expect(store.selectedRowId).toBe('g-dense-jungle')
    expect(store.revealChartOverrides).toEqual(['G'])
    expect(rowById(wrapper, 'g-dense-jungle').attributes('data-selected')).toBe('true')
    expect(panel(wrapper).find('[data-test="terrain-chart-detail-label"]').text()).toBe(
      'Dense Jungle dmn',
    )

    open.value = false
    await nextTick()
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })

  it('resets transient reveal on preference change, reset, and close', async () => {
    const { wrapper, open } = mountSurface()
    const store = useTerrainChartStore()
    const surface = panel(wrapper)

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.revealChartOverrides).toEqual(['G'])

    await surface.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    expect(store.revealChartOverrides).toEqual([])
    expect(store.selectedRowId).toBeNull()
    expect(rowById(wrapper, 'g-dense-jungle').exists()).toBe(false)
    expect(surface.find('[data-test="terrain-chart-detail-empty"]').exists()).toBe(true)

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.revealChartOverrides).toEqual(['G'])
    await surface.find('[data-test="terrain-chart-reset"]').trigger('click')
    expect(store.revealChartOverrides).toEqual([])
    expect(store.selectedRowId).toBeNull()

    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    expect(store.revealChartOverrides).toEqual(['G'])
    open.value = false
    await nextTick()
    expect(store.revealChartOverrides).toEqual([])
    expect(store.selectedRowId).toBeNull()
  })

  it('keeps an eligible selection when preferences change and does not mutate saved prefs on search', async () => {
    const { wrapper, updatePreferences } = mountSurface()
    const store = useTerrainChartStore()
    const surface = panel(wrapper)

    await selectRow(wrapper, 'b-woods')
    await surface.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    expect(store.selectedRowId).toBe('b-woods')
    expect(store.revealChartOverrides).toEqual([])

    await surface.find('[data-test="terrain-chart-search"]').setValue('bocage')
    expect(store.selectedRowId).toBe('b-woods')
    expect(updatePreferences).toHaveBeenCalledTimes(1)
  })
})
