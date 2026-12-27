import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import TankToolSurface from '@/components/game-data/TankToolSurface.vue'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/stores/tankTool'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeGameDatum, makeRule } from './helpers/fakeContentSource'
import type { GameDatum } from '@/types/domain'

function vehicle(
  id: string,
  content: Record<string, unknown>,
  name: string,
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'vehicle',
    slug: id,
    name,
    content: {
      nation: 'german',
      name,
      type: 'MT',
      counters: '4',
      dates: '44-45',
      size: '1',
      af: '6/3',
      ta: '',
      ot: '0',
      ma: '75',
      ma_mount: 'T',
      'ma_no-AP': '0',
      'ma_no-HE': '0',
      sa: '',
      sa_mount: '',
      gt: 'T',
      am: '',
      b: '11',
      x: '0',
      ife: '0',
      rof: '1',
      mp: '15',
      gp: 'L',
      bpv: '40',
      rf: '1.3',
      note: '',
      dagger: '',
      notes: '',
      ...content,
    },
  })
}

function ordnance(id: string, content: Record<string, unknown>, name: string): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'ordnance',
    slug: id,
    name,
    content: {
      nation: 'us',
      name,
      type: 'AT',
      counters: '2',
      csize: "<span style='text-decoration:overline'>60*</span>",
      rof: '2',
      b: '10',
      range: '1-5',
      m: '8',
      tsize: '',
      dates: '43-45',
      special: 'NT, QSU, H6<sup>1</sup>, s8',
      bpv: '20',
      rf: '1.2',
      note: '',
      dagger: '',
      notes: '',
      ...content,
    },
  })
}

const fixtures: GameDatum[] = [
  vehicle(
    'v-panther',
    {
      nation: 'german',
      name: 'Panther',
      dates: '43-45',
      af: '8/4',
      ta: '+FSR',
      ma: '75L',
      gt: 'T',
      am: 'A4<sup>1</sup>',
      note: 'Fast<br><b>medium</b> tank.',
      dagger: 'Dagger mentions {{A:AF}}.',
      notes: 'See {{L:H.2.0.14}}<sup>F</sup> and <script>alert(1)</script>',
    },
    'Panther',
  ),
  vehicle(
    'v-m4',
    {
      nation: 'us',
      name: 'M4 Sherman',
      dates: '44-45',
      ma: '75',
      gt: 'T',
    },
    'M4 Sherman',
  ),
  vehicle(
    'v-stuart',
    {
      nation: 'british',
      name: 'Stuart III(a)',
      dates: '41-43',
      ma: '37LL',
      gt: 'ST',
    },
    'Stuart III(a)',
  ),
  vehicle(
    'v-super-stuart',
    {
      nation: 'british',
      name: 'Super Stuart',
      dates: '43-44',
      ma: '40L',
      gt: 'ST',
    },
    'Super Stuart',
  ),
  ordnance(
    'o-bazooka',
    {
      nation: 'us',
      name: 'Bazooka',
      csize: "<span style='text-decoration:overline'>60*</span>",
      special: 'NT, QSU, H6<sup>1</sup>, s8',
      note: 'Intro note.',
      dagger: 'Dagger note.',
      notes: 'More {{L:H.2.0.14}}.',
    },
    'Bazooka',
  ),
]

async function setupSurface(options: { open?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  contentSource.reset()
  useOnline().online.value = true
  installViewportMatchMedia(1600)
  localStorage.clear()

  await contentSource.seedSystem({
    modules: [
      {
        id: 'core',
        isCore: true,
        sortOrder: 0,
        permissions: { 'content.view_draft': true, 'content.view_released': false },
      },
    ],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    moduleId: 'core',
    items: [
      makeRule('rule-h', {
        module_id: 'core',
        number: 'H.2.0.14',
        title: 'H.2.0.14 Note',
        content: 'Rule text.',
      }),
    ],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'game-data',
    moduleId: 'core',
    items: fixtures,
  })
  const contentStore = useContentStore()
  await Promise.all([
    contentStore.fetchRules('sys1', 'core'),
    contentStore.fetchGameData('sys1', 'core'),
  ])

  const open = ref(options.open ?? true)
  const wrapper = mount(
    defineComponent({
      components: { TankToolSurface },
      setup: () => ({ open }),
      template: `<TankToolSurface :open="open" @close="open = false" />`,
    }),
    {
      global: {
        plugins: [pinia],
        stubs: { ...dialogStubs() },
      },
    },
  )
  await nextTick()
  return { wrapper, open, pinia }
}

function reference(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[data-test="tank-reference"]')
}

function rowNames(wrapper: ReturnType<typeof mount>): string[] {
  return reference(wrapper)
    .findAll('[data-test="tank-reference-row"]')
    .map((row) => row.find('span.truncate').text())
}

describe('Tank Tool Reference tab', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows debounced-safe controls, nations present, count, alphabetical rows, and empty detail state', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    expect(root.exists()).toBe(true)
    expect(root.find('h2').text()).toBe('Reference')
    expect(root.find('[data-test="tank-reference-search"]').attributes('aria-label')).toBe(
      'Search units',
    )
    expect(root.find('[data-test="tank-reference-type-all"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(
      root.find('[data-test="tank-reference-type-vehicle"]').attributes('aria-pressed'),
    ).toBe('false')
    expect(root.find('[data-test="tank-reference-type-ordnance"]').attributes('aria-pressed')).toBe(
      'false',
    )

    const nations = root
      .findAll('[data-test="tank-reference-nation"] option')
      .map((option) => option.attributes('value'))
    expect(nations).toEqual(['', 'british', 'german', 'us'])

    expect(root.find('[data-test="tank-reference-count"]').text()).toBe('5 units')
    expect(rowNames(wrapper)).toEqual([
      'Bazooka',
      'M4 Sherman',
      'Panther',
      'Stuart III(a)',
      'Super Stuart',
    ])
    expect(root.find('[data-test="tank-reference-detail-empty"]').text()).toContain(
      'Select a unit',
    )
    expect(root.find('[data-test="tank-reference-detail"]').exists()).toBe(false)
  })

  it('filters by type and nation and updates the result count', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-type-vehicle"]').trigger('click')
    expect(store.reference.typeFilter).toBe('vehicle')
    expect(root.find('[data-test="tank-reference-type-vehicle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(rowNames(wrapper)).toEqual([
      'M4 Sherman',
      'Panther',
      'Stuart III(a)',
      'Super Stuart',
    ])
    expect(root.find('[data-test="tank-reference-count"]').text()).toBe('4 units')

    await root.find('[data-test="tank-reference-type-ordnance"]').trigger('click')
    expect(store.reference.typeFilter).toBe('ordnance')
    expect(rowNames(wrapper)).toEqual(['Bazooka'])
    expect(root.find('[data-test="tank-reference-count"]').text()).toBe('1 unit')

    await root.find('[data-test="tank-reference-type-all"]').trigger('click')
    await root.find('[data-test="tank-reference-nation"]').setValue('us')
    expect(store.reference.nation).toBe('us')
    expect(rowNames(wrapper)).toEqual(['Bazooka', 'M4 Sherman'])
    expect(root.find('[data-test="tank-reference-count"]').text()).toBe('2 units')

    await root.find('[data-test="tank-reference-nation"]').setValue('')
    expect(store.reference.nation).toBeNull()
    expect(rowNames(wrapper)).toHaveLength(5)
  })

  it('debounces case-insensitive search and ranks prefix matches before contains matches', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    const root = reference(wrapper)
    const search = root.find('[data-test="tank-reference-search"]')
    vi.useFakeTimers()

    await search.setValue('STUART')
    expect(store.reference.searchQuery).toBe('STUART')
    // Debounced: the list has not changed yet.
    expect(rowNames(wrapper)).toHaveLength(5)

    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual(['Stuart III(a)', 'Super Stuart'])
    expect(root.find('[data-test="tank-reference-count"]').text()).toBe('2 units')

    await root.find('[data-test="tank-reference-search-clear"]').trigger('click')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(store.reference.searchQuery).toBe('')
    expect(rowNames(wrapper)).toHaveLength(5)
  })

  it('selects a vehicle, renders every group and empty fields omitted, normalized marks, and safe notes', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBe('v-panther')
    const selectedRow = root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
    expect(selectedRow.attributes('aria-pressed')).toBe('true')
    expect(selectedRow.attributes('data-selected')).toBe('true')

    const detail = root.find('[data-test="tank-reference-detail"]')
    expect(detail.find('[data-test="tank-reference-detail-name"]').text()).toBe('Panther')
    expect(
      detail.findAll('section').map((section) => section.attributes('data-test')),
    ).toEqual([
      'tank-reference-group-identity',
      'tank-reference-group-armor-target',
      'tank-reference-group-armament',
      'tank-reference-group-movement',
      'tank-reference-group-notes',
    ])

    // Empty fields are omitted, present raw fields keep their raw labels.
    const fieldKeys = detail
      .findAll('[data-test="tank-reference-field"]')
      .map((field) => field.attributes('data-field-key'))
    expect(fieldKeys).toContain('af')
    expect(fieldKeys).toContain('ta')
    expect(fieldKeys).not.toContain('sa')
    const taField = detail.find('[data-test="tank-reference-field"][data-field-key="ta"]')
    expect(taField.find('dt').text()).toBe('ta')
    expect(taField.text()).toContain('+FSR')

    const amField = detail.find('[data-test="tank-reference-field"][data-field-key="am"]')
    const marked = amField.find('[data-test="tank-reference-marked-value"]')
    expect(marked.attributes('data-superscripts')).toBe('1')
    expect(marked.find('.align-super').text()).toBe('1')

    // Notes/dagger/notes pass through RuleContent safely.
    const notesGroup = detail.find('[data-test="tank-reference-group-notes"]')
    expect(notesGroup.find('[data-test^="tank-reference-rule-content"]').exists()).toBe(true)
    const link = notesGroup.find('a[data-rule-number="H.2.0.14"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('data-rule-state')).toBe('active')
    expect(notesGroup.find('[data-rule-context]').exists()).toBe(true)
    expect(notesGroup.find('sup').text()).toBe('F')
    expect(notesGroup.find('br').exists()).toBe(true)
    // Raw HTML from a unit note is escaped and displayed literally, not injected.
    expect(notesGroup.find('script').exists()).toBe(false)
    expect(notesGroup.text()).toContain('<script>alert(1)</script>')
    expect(detail.find('[data-acronym-term="AF"]').exists()).toBe(true)
  })

  it('renders ordnance groups including normalized overline and superscript marks', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()

    const detail = root.find('[data-test="tank-reference-detail"]')
    expect(detail.findAll('section').map((section) => section.attributes('data-test'))).toEqual([
      'tank-reference-group-identity',
      'tank-reference-group-weapon',
      'tank-reference-group-notes',
    ])
    const csizeField = detail.find(
      '[data-test="tank-reference-field"][data-field-key="csize"]',
    )
    const csize = csizeField.find('[data-test="tank-reference-marked-value"]')
    expect(csize.attributes('data-overline')).toBe('true')
    expect(csize.attributes('data-underline')).toBe('false')
    expect(csize.find('.rule-overline').text()).toBe('60*')
    expect(csize.text()).toBe('60*')

    const special = detail
      .find('[data-test="tank-reference-field"][data-field-key="special"]')
      .find('[data-test="tank-reference-marked-value"]')
    expect(special.attributes('data-superscripts')).toBe('1')
    expect(special.find('.align-super').text()).toBe('1')
  })

  it('supports back navigation and keeps the mobile/wide pane hooks without viewport breakpoints', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    const root = reference(wrapper)

    expect(root.classes()).toContain('@container/tank-reference')
    expect(root.find('[data-test="tank-reference-layout"]').classes()).toContain(
      '@min-[560px]/tank-reference:flex-row',
    )
    expect(root.find('[data-test="tank-reference-list-pane"]').classes()).toContain('flex')
    expect(root.find('[data-test="tank-reference-detail-pane"]').classes()).toContain('hidden')
    expect(root.find('[data-test="tank-reference-detail-pane"]').classes()).toContain(
      '@min-[560px]/tank-reference:flex',
    )

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    expect(root.find('[data-test="tank-reference-list-pane"]').classes()).toContain('hidden')
    expect(root.find('[data-test="tank-reference-list-pane"]').classes()).toContain(
      '@min-[560px]/tank-reference:flex',
    )
    expect(root.find('[data-test="tank-reference-detail-pane"]').classes()).toContain('flex')
    const back = root.find('[data-test="tank-reference-back"]')
    expect(back.classes()).toContain('@min-[560px]/tank-reference:hidden')
    expect(back.classes()).toContain('h-8')

    for (const element of root.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }

    await back.trigger('click')
    await nextTick()
    expect(store.reference.selectedUnitId).toBeNull()
    expect(root.find('[data-test="tank-reference-detail"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-detail-empty"]').exists()).toBe(true)
    expect(root.find('[data-test="tank-reference-list-pane"]').classes()).toContain('flex')
  })

  it('keeps the selected list row visible with scrollIntoView', async () => {
    const { wrapper } = await setupSurface()
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' })
    scrollSpy.mockRestore()
  })

  it('persists filters and selection across closing and reopening the tool surface', async () => {
    const { wrapper, open } = await setupSurface()
    const store = useTankToolStore()
    const root = reference(wrapper)
    vi.useFakeTimers()

    await root.find('[data-test="tank-reference-search"]').setValue('stuart')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    await root.find('[data-test="tank-reference-nation"]').setValue('british')
    expect(rowNames(wrapper)).toEqual(['Stuart III(a)', 'Super Stuart'])
    await root.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()

    const reopened = reference(wrapper)
    expect((reopened.find('[data-test="tank-reference-search"]').element as HTMLInputElement).value).toBe(
      'stuart',
    )
    expect((reopened.find('[data-test="tank-reference-nation"]').element as HTMLSelectElement).value).toBe(
      'british',
    )
    expect(store.reference.searchQuery).toBe('stuart')
    expect(store.reference.nation).toBe('british')
    expect(store.reference.selectedUnitId).toBe('v-stuart')
    expect(reopened.find('[data-test="tank-reference-detail-name"]').text()).toBe('Stuart III(a)')
  })
})
