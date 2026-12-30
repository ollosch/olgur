import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { dialogStubs } from './helpers/dialogStubs'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/lib/http', async (importOriginal) => (await import('./helpers/fakeContentSourceMocks')).httpRequestMock(importOriginal))

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import TankToolSurface from '@/tools/tank/components/TankToolSurface.vue'
import TankListCounterThumbnail from '@/tools/tank/components/TankListCounterThumbnail.vue'
import TankUnitDetail from '@/tools/tank/components/TankUnitDetail.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import { parseAslUnit } from '@/tools/tank/lib/units'
import { useContentStore } from '@/stores/content'
import { useProofreadStore } from '@/stores/proofread'
import { useReaderContextStore } from '@/stores/readerContext'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeGameDatum, makeRule } from './helpers/fakeContentSource'
import {
  datePoint,
  dateRange,
  makeAmmoEntry,
  makeArmor,
  makeException,
  makeFeatures,
  makeNoteRef,
  makeOrdnanceContent,
  makeTargetSize,
  makeVehicleContent,
  makeWeapon,
  unitDates,
} from './helpers/aslUnitFixtures'
import type { GameDatum } from '@/types/domain'

function vehicle(
  id: string,
  content: Partial<import('@/tools/tank/types').NormalizedVehicle>,
  name: string,
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'vehicle',
    slug: id,
    name,
    content: makeVehicleContent({ id, name, ...content }) as unknown as Record<string, unknown>,
  })
}

function ordnance(
  id: string,
  content: Partial<import('@/tools/tank/types').NormalizedOrdnance>,
  name: string,
): GameDatum {
  return makeGameDatum(id, {
    module_id: 'core',
    type: 'ordnance',
    slug: id,
    name,
    content: makeOrdnanceContent({ id, name, ...content }) as unknown as Record<string, unknown>,
  })
}

const fixtures: GameDatum[] = [
  vehicle(
    'v-panther',
    {
      nation: 'german',
      name: 'Panther',
      slug: 'german_panther',
      counter_image: 'german_panther.png',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(1),
      armor: makeArmor(
        { frontHull: 8, frontTurret: 11, sideHull: 4, sideTurret: 6, rearHull: 4, rearTurret: 6 },
        { rawAf: '8/4', rawTa: '+FSR' },
      ),
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [
        makeAmmoEntry('APCR', {
          depletion: [
            {
              number: 4,
              start: { year: 1941, month: null },
              end: { year: 1941, month: 12 },
              onward: false,
              theater: null,
              unknown_tokens: []
            }
          ]
        }),
      ],
      note: 'Fast\n__medium__ tank. See {{L:H.2.0.14}}.',
      rf_notes: 'See {{A:RF}}.',
      note_refs: [
        makeNoteRef({
          rule: 'H.2.0.2',
          letter: 'B',
          superscripts: ['1'],
          dagger: true,
        }),
        makeNoteRef({
          rule: 'H.2.0.19',
          letter: 'S',
        }),
        makeNoteRef({
          rule: 'H.2.0.14',
          letter: null,
          superscripts: ['F'],
        }),
        makeNoteRef({
          rule: 'H.2.0.7',
          letter: 'G',
          struck: true,
        }),
        makeNoteRef({ rule: null, letter: 'P' }),
      ],
      exceptions: [
        makeException({ subjects: ['armor'], text: 'Exception mentions {{A:AF}}.' }),
        makeException({ subjects: ['general'], text: 'Raw <script>alert(1)</script> stays literal.' }),
      ],
    },
    'Panther',
  ),
  vehicle(
    'v-m4',
    {
      nation: 'us',
      name: 'M4 Sherman',
      slug: 'us_m4_sherman',
      dates: unitDates(null, null, ''),
      counters: null,
      bpv: null,
      rf: null,
      rf_notes: null,
      weapon: makeWeapon({  display: '75', caliber_mm: 75, barrel: null, gun_type: 't' }),
    },
    'M4 Sherman',
  ),
  vehicle(
    'v-stuart',
    {
      nation: 'british',
      name: 'Stuart III(a)',
      slug: 'british_stuart_iiia',
      counter_image: 'british_stuart_iiia.png',
      dates: dateRange(1941, 1943),
      weapon: makeWeapon({  display: '37LL', caliber_mm: 37, barrel: 'extra_long', gun_type: 'st' }),
    },
    'Stuart III(a)',
  ),
  vehicle(
    'v-super-stuart',
    {
      nation: 'british',
      name: 'Super Stuart',
      dates: dateRange(1943, 1944),
      weapon: makeWeapon({  display: '40L', caliber_mm: 40, barrel: 'long', gun_type: 'st' }),
    },
    'Super Stuart',
  ),
  ordnance(
    'o-bazooka',
    {
      nation: 'us',
      name: 'Bazooka',
      slug: 'us_bazooka',
      counter_image: 'us_bazooka.png',
      weapon: makeWeapon({
        display: '60*',
        caliber_mm: 60,
        barrel: 'short',
        no_ap: true,
        mount: 'non_turreted',
        gun_type: 'nt'
      }),
      ammo: [makeAmmoEntry('SMOKE')],
      features: makeFeatures({ qsu: true }),
      note: 'Intro note.',
      note_refs: [
        makeNoteRef({ rule: 'H.2.0.14', letter: null }),
      ],
      exceptions: [makeException({ subjects: ['smoke_dispensers'], text: 'Smoke note.' })],
    },
    'Bazooka',
  ),
]

async function setupSurface(options: { open?: boolean; items?: GameDatum[] } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  contentSource.reset()
  useOnline().online.value = true
  installViewportMatchMedia(1600)
  localStorage.clear()

  await contentSource.seedSystem({
    slug: 'asl',
    modules: [
      {
        id: 'core',
        slug: 'core',
        isCore: true,
        sortOrder: 0,
        permissions: { 'content.view_draft': true, 'content.view_released': false },
      } as unknown as Record<string, unknown>,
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
      makeRule('rule-b', {
        module_id: 'core',
        number: 'H.2.0.2',
        title: 'H.2.0.2 Note B',
        content: 'Rule B text.',
      }),
      makeRule('rule-s', {
        module_id: 'core',
        number: 'H.2.0.19',
        title: 'H.2.0.19 Note S',
        content: 'Rule S text.',
      }),
    ],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'game-data',
    moduleId: 'core',
    items: options.items ?? fixtures,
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

async function clickTypeFilter(
  wrapper: ReturnType<typeof mount>,
  type: 'vehicle' | 'ordnance',
): Promise<void> {
  await wrapper.find(`[data-test="tank-reference-type-${type}"]`).trigger('click')
  await nextTick()
}

function mountDetailDatum(datum: GameDatum) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const unit = parseAslUnit(datum)
  if (!unit) throw new Error('expected parsed unit')
  return mount(TankUnitDetail, {
    props: { unit },
    global: { plugins: [pinia] },
  })
}

function mountThumbnail(datum: GameDatum, pinia = createPinia()) {
  setActivePinia(pinia)
  const unit = parseAslUnit(datum)
  if (!unit) throw new Error('expected parsed unit')
  return mount(TankListCounterThumbnail, {
    props: { unit },
    global: { plugins: [pinia] },
  })
}

describe('Tank Tool Reference tab', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows an empty default Reference view with controls, nations, and empty detail state', async () => {
    const { wrapper } = await setupSurface()

    expect(wrapper.find('h2').text()).toBe('Reference')
    expect(wrapper.find('[data-test="tank-reference-search"]').attributes('aria-label')).toBe(
      'Search units',
    )
    expect(
      wrapper.find('[data-test="tank-reference-type-vehicle"]').attributes('aria-pressed'),
    ).toBe('false')
    expect(wrapper.find('[data-test="tank-reference-type-ordnance"]').attributes('aria-pressed')).toBe(
      'false',
    )

    const nations = wrapper.findAll('[data-test="tank-reference-nation"] option')
      .map((option) => option.attributes('value'))
    expect(nations).toEqual(['', 'british', 'german', 'us'])

    expect(wrapper.find('[data-test="tank-reference-count"]').exists()).toBe(false)
    expect(rowNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'Search or choose a filter to browse units.',
    )
    expect(wrapper.find('[data-test="tank-reference-detail-empty"]').text()).toContain(
      'Select a unit',
    )
    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(false)
  })

  it('renders lazy front counter thumbnails in list rows', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')

    const panther = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
    expect(panther.text()).toContain('Panther')
    expect(panther.text()).toContain('MT')
    const container = panther.find('[data-test="tank-reference-row-counter"]')
    const thumbnail = container.find('[data-test="tank-reference-row-thumbnail"]')
    expect(thumbnail.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther\.png$/,
    )
    expect(thumbnail.attributes('alt')).toBe('Panther counter')
    expect(thumbnail.attributes('loading')).toBe('lazy')
    expect(panther.find('[data-test="tank-reference-row-fallback"]').exists()).toBe(false)

    await clickTypeFilter(wrapper, 'ordnance')
    const bazooka = wrapper.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]')
    expect(bazooka.find('[data-test="tank-reference-row-thumbnail"]').attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/us_bazooka\.png$/,
    )
    expect(bazooka.find('[data-test="tank-reference-row-thumbnail"]').attributes('alt')).toBe(
      'Bazooka counter',
    )
  })

  it('shows coloured nationality-code fallback badges when counter filename or media context is missing', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')

    const m4 = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-m4"]')
    expect(m4.find('img').exists()).toBe(false)
    const usFallback = m4.find('[data-test="tank-reference-row-fallback"]')
    expect(usFallback.text()).toBe('US')
    expect(usFallback.attributes('role')).toBe('img')
    expect(usFallback.attributes('aria-label')).toBe('US counter unavailable')

    const superStuart = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-super-stuart"]')
    expect(superStuart.find('img').exists()).toBe(false)
    const britishFallback = superStuart.find('[data-test="tank-reference-row-fallback"]')
    expect(britishFallback.text()).toBe('BR')

    // Missing media context hides the image even when a filename is present.
    const noContext = mountThumbnail(
      vehicle(
        'v-no-context',
        { nation: 'german', slug: 'german_tank', counter_image: 'german_tank.png' },
        'Context Tank',
      ),
    )
    expect(noContext.find('img').exists()).toBe(false)
    const germanFallback = noContext.find('[data-test="tank-reference-row-fallback"]')
    expect(germanFallback.text()).toBe('GE')
    expect(germanFallback.attributes('aria-label')).toBe('German counter unavailable')

    const derivedCode = mountThumbnail(
      vehicle('v-derived', { nation: 'new zealand', counter_image: null }, 'Kiwi Tank'),
    )
    expect(derivedCode.find('[data-test="tank-reference-row-fallback"]').text()).toBe('NZ')
  })

  it('hides failed list thumbnails with fallback and resets error state on unit or filename change', async () => {
    const { wrapper, pinia } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')
    const panther = () => wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')

    await panther().find('[data-test="tank-reference-row-thumbnail"]').trigger('error')
    await nextTick()
    expect(panther().find('img').exists()).toBe(false)
    const fallback = panther().find('[data-test="tank-reference-row-fallback"]')
    expect(fallback.text()).toBe('GE')
    expect(
      wrapper
        .find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]')
        .find('[data-test="tank-reference-row-thumbnail"]')
        .attributes('src'),
    ).toMatch(/british_stuart_iiia\.png$/)

    const unit = parseAslUnit(fixtures[0]!)
    if (!unit) throw new Error('expected parsed unit')
    const direct = mount(TankListCounterThumbnail, {
      props: { unit },
      global: { plugins: [pinia] },
    })
    await direct.find('[data-test="tank-reference-row-thumbnail"]').trigger('error')
    await nextTick()
    expect(direct.find('img').exists()).toBe(false)
    expect(direct.find('[data-test="tank-reference-row-fallback"]').text()).toBe('GE')

    await direct.setProps({ unit: { ...unit, counterImage: 'german_panther_v2.png' } })
    await nextTick()
    const renamed = direct.find('[data-test="tank-reference-row-thumbnail"]')
    expect(renamed.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther_v2\.png$/,
    )

    await renamed.trigger('error')
    await nextTick()
    expect(direct.find('img').exists()).toBe(false)
    await direct.setProps({
      unit: { ...unit, id: 'v-panther-other', counterImage: 'german_panther_v2.png' },
    })
    await nextTick()
    expect(
      direct.find('[data-test="tank-reference-row-thumbnail"]').attributes('src'),
    ).toMatch(/german_panther_v2\.png$/)
  })

  it('shows compact rows with name and type while nation filter remains', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')

    const panther = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
    expect(panther.find('[data-test="tank-reference-row-name"]').text()).toBe('Panther')
    expect(panther.find('[data-test="tank-reference-row-type"]').text()).toBe('MT')

    const stuart = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]')
    expect(stuart.find('[data-test="tank-reference-row-type"]').text()).toBe('MT')

    await clickTypeFilter(wrapper, 'ordnance')
    const bazooka = wrapper.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]')
    expect(bazooka.find('[data-test="tank-reference-row-type"]').text()).toBe('AT')

    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper.find('[data-test="tank-reference-nation"]').setValue('german')
    expect(rowNames(wrapper)).toEqual(['Panther'])
  })

  it('shows filtered browse rows when only a type or nation filter is active and toggles the type off', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()

    await clickTypeFilter(wrapper, 'vehicle')
    expect(store.reference.typeFilter).toBe('vehicle')
    expect(wrapper.find('[data-test="tank-reference-type-vehicle"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(rowNames(wrapper)).toEqual([
      'M4 Sherman',
      'Panther',
      'Stuart III(a)',
      'Super Stuart',
    ])
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('4 units')

    await clickTypeFilter(wrapper, 'ordnance')
    expect(store.reference.typeFilter).toBe('ordnance')
    expect(wrapper.find('[data-test="tank-reference-type-ordnance"]').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(rowNames(wrapper)).toEqual(['Bazooka'])
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('1 unit')

    await clickTypeFilter(wrapper, 'ordnance')
    expect(store.reference.typeFilter).toBeNull()
    expect(wrapper.find('[data-test="tank-reference-count"]').exists()).toBe(false)
    expect(rowNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'Search or choose a filter to browse units.',
    )

    await wrapper.find('[data-test="tank-reference-nation"]').setValue('us')
    expect(store.reference.nation).toBe('us')
    expect(rowNames(wrapper)).toEqual(['Bazooka', 'M4 Sherman'])
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('2 units')

    await wrapper.find('[data-test="tank-reference-nation"]').setValue('')
    expect(store.reference.nation).toBeNull()
    expect(wrapper.find('[data-test="tank-reference-count"]').exists()).toBe(false)
    expect(rowNames(wrapper)).toEqual([])
  })

  it('searches all units ignoring active filters and restores the filtered browse list when cleared', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    vi.useFakeTimers()

    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper.find('[data-test="tank-reference-nation"]').setValue('us')
    expect(rowNames(wrapper)).toEqual(['Bazooka'])

    const search = wrapper.find('[data-test="tank-reference-search"]')
    await search.setValue('panther')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual(['Panther'])
    expect(store.reference.typeFilter).toBe('ordnance')
    expect(store.reference.nation).toBe('us')
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('1 unit')

    await wrapper.find('[data-test="tank-reference-search-clear"]').trigger('click')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual(['Bazooka'])
    expect(store.reference.typeFilter).toBe('ordnance')
    expect(store.reference.nation).toBe('us')
    expect(
      wrapper.find('[data-test="tank-reference-type-ordnance"]').attributes('aria-pressed'),
    ).toBe('true')
  })

  it('shows distinct empty messages for no data, default prompt, no search matches, and no filter matches', async () => {
    const empty = await setupSurface({ items: [] })
    expect(empty.wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'No vehicle or ordnance data is available.',
    )

    const { wrapper } = await setupSurface()
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'Search or choose a filter to browse units.',
    )

    vi.useFakeTimers()
    await wrapper.find('[data-test="tank-reference-search"]').setValue('zzz')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'No units match your search.',
    )
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('0 units')

    await wrapper.find('[data-test="tank-reference-search-clear"]').trigger('click')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper.find('[data-test="tank-reference-nation"]').setValue('german')
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'No units match the current filters.',
    )
    expect(rowNames(wrapper)).toEqual([])
  })

  it('debounces case-insensitive lowercase search and ranks prefix matches before contains matches', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    const search = wrapper.find('[data-test="tank-reference-search"]')
    vi.useFakeTimers()

    await search.setValue('stuart')
    expect(store.reference.searchQuery).toBe('stuart')
    // Debounced: the default empty list has not changed yet.
    expect(rowNames(wrapper)).toEqual([])

    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual(['Stuart III(a)', 'Super Stuart'])
    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('2 units')

    await wrapper.find('[data-test="tank-reference-search-clear"]').trigger('click')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(store.reference.searchQuery).toBe('')
    expect(rowNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-reference-count"]').exists()).toBe(false)
  })

  it('applies the shared case rule to tank reference search', async () => {
    const { wrapper } = await setupSurface()
    const search = wrapper.find('[data-test="tank-reference-search"]')
    vi.useFakeTimers()

    await search.setValue('STUART')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual([])
    expect(wrapper.find('[data-test="tank-reference-empty"]').text()).toBe(
      'No units match your search.',
    )

    await search.setValue('Stuart')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual(['Stuart III(a)', 'Super Stuart'])

    await search.setValue('sTuArT')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    expect(rowNames(wrapper)).toEqual([])
  })

  it('selects a vehicle with compact header, collapsed metadata, and safe notes/exceptions', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBe('v-panther')
    const selectedRow = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
    expect(selectedRow.attributes('aria-pressed')).toBe('true')
    expect(selectedRow.attributes('data-selected')).toBe('true')

    const detail = wrapper.find('[data-test="tank-reference-detail"]')
    expect(detail.find('[data-test="tank-reference-detail-name"]').text()).toBe('Panther')
    expect(detail.find('[data-test="tank-reference-detail-nation"]').text()).toBe('German')
    expect(detail.find('[data-test="tank-reference-detail-type"]').text()).toBe('MT')
    expect(detail.text().match(/German/g)).toHaveLength(1)

    // Groups appear in the new order; metadata is a collapsed disclosure below Movement.
    expect(
      detail
        .findAll('[data-test^="tank-reference-group-"]')
        .map((section) => section.attributes('data-test')),
    ).toEqual([
      'tank-reference-group-armor-target',
      'tank-reference-group-armament',
      'tank-reference-group-movement',
      'tank-reference-group-metadata',
      'tank-reference-group-note',
      'tank-reference-group-note-refs',
      'tank-reference-group-exceptions',
    ])
    const metadata = detail.find('details[data-test="tank-reference-group-metadata"]')
    expect(metadata.attributes('open')).toBeUndefined()
    expect(metadata.find('summary').text()).toContain('Metadata')
    expect(
      metadata
        .findAll('[data-test="tank-reference-field"]')
        .map((field) => field.attributes('data-field-key')),
    ).toEqual(['counters', 'dates', 'bpv', 'rf', 'rf_notes'])
    expect(metadata.find('[data-field-key="counters"]').text()).toContain('4')
    expect(metadata.find('[data-field-key="dates"]').text()).toContain('1943 – 1945')
    expect(metadata.find('[data-field-key="bpv"]').text()).toContain('40')
    expect(metadata.find('[data-field-key="rf"]').text()).toContain('1.3')
    expect(
      metadata.find('[data-field-key="rf_notes"] [data-acronym-term="RF"]').text(),
    ).toContain('RF')
    expect(metadata.find('[data-rule-context]').attributes('data-rule-context')).toBe('core')

    // Empty optional fields are omitted; normalized armor and ammo are shown.
    const fieldKeys = detail
      .findAll('[data-test="tank-reference-field"]')
      .map((field) => field.attributes('data-field-key'))
    expect(fieldKeys).toContain('armor')
    expect(fieldKeys).toContain('ammo')
    expect(fieldKeys).not.toContain('sa')
    const armorField = detail.find('[data-test="tank-reference-field"][data-field-key="armor"]')
    expect(armorField.find('dt').text()).toBe('Armor')
    expect(armorField.find('[data-test="tank-reference-armor-status"]').text()).toBe('Armored')
    expect(armorField.findAll('[data-test="tank-reference-armor-cell"]')).toHaveLength(6)
    expect(
      armorField
        .find('[data-test="tank-reference-armor-cell"][data-facing="front"][data-aspect="turret"]')
        .attributes('data-af'),
    ).toBe('11')
    const amField = detail.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    expect(amField.text()).toContain('APCR')
    expect(amField.text()).toContain('1941')

    // Specific note prose renders in its own titled section via safe RuleContent.
    const noteSection = detail.find('[data-test="tank-reference-group-note"]')
    expect(noteSection.find('h4').text()).toBe('Unit Note')
    expect(noteSection.find('[data-test="tank-reference-rule-content"]').attributes('data-rule-context')).toBe(
      'core',
    )
    expect(noteSection.findAll('br')).toHaveLength(1)
    expect(noteSection.find('strong').text()).toBe('medium')
    expect(noteSection.text()).toContain('Fast')
    expect(noteSection.text()).toContain('medium')
    expect(noteSection.find('a[data-rule-number="H.2.0.14"]').attributes('data-rule-state')).toBe(
      'active',
    )

    // Multi-applicable note refs are readable linked chips, preserving modifiers accessibly.
    const refsSection = detail.find('[data-test="tank-reference-group-note-refs"]')
    expect(refsSection.find('h4').text()).toBe('Note References')
    const chips = refsSection.findAll('[data-test="tank-reference-note-ref"]')
    expect(chips).toHaveLength(5)
    const noteB = chips[0]!
    expect(noteB.find('a[data-rule-number="H.2.0.2"]').text()).toBe('Note B')
    expect(noteB.find('a[data-rule-number="H.2.0.2"]').attributes('data-rule-state')).toBe('active')
    expect(noteB.attributes('data-dagger')).toBe('true')
    expect(noteB.attributes('aria-label')).toContain('Note B')
    expect(noteB.attributes('aria-label')).toContain('superscript 1')
    expect(noteB.attributes('aria-label')).toContain('dagger')
    expect(noteB.find('sup').text()).toBe('1')
    expect(chips[1]!.find('a[data-rule-number="H.2.0.19"]').text()).toBe('Note S')
    expect(chips[1]!.attributes('data-dagger')).toBe('false')
    expect(chips[2]!.find('a[data-rule-number="H.2.0.14"]').text()).toBe('Rule H.2.0.14')
    expect(chips[2]!.find('sup').text()).toBe('F')
    expect(chips[3]!.attributes('data-struck')).toBe('true')
    expect(chips[3]!.find('a[data-rule-number="H.2.0.7"]').text()).toBe('Note G\u0338')
    expect(chips[3]!.attributes('aria-label')).toContain('struck through (negated)')
    expect(chips[4]!.find('a').exists()).toBe(false)
    expect(chips[4]!.text()).toContain('Note P')
    expect(refsSection.find('[data-rule-context]').attributes('data-rule-context')).toBe('core')

    // Exceptions render beside the affected field and in the titled Exceptions section.
    const exceptionsSection = detail.find('[data-test="tank-reference-group-exceptions"]')
    expect(exceptionsSection.find('h4').text()).toBe('Exceptions')
    const exceptionItems = exceptionsSection.findAll('[data-test="tank-reference-exception"]')
    expect(exceptionItems).toHaveLength(2)
    expect(exceptionItems[0]!.attributes('data-exception-subjects')).toBe('armor')
    expect(exceptionItems[0]!.text()).toContain('Armor')
    expect(exceptionItems[0]!.text()).toContain('Exception mentions AF.')
    expect(exceptionItems[0]!.find('[data-acronym-term="AF"]').text()).toBe('AF')
    expect(exceptionItems[1]!.attributes('data-exception-subjects')).toBe('general')
    expect(exceptionItems[1]!.text()).toContain('General')
    expect(exceptionItems[1]!.text()).toContain('<script>alert(1)</script>')
    expect(exceptionsSection.find('script').exists()).toBe(false)
    const inlineExceptions = detail.findAll('[data-test="tank-reference-field-exception"]')
    expect(inlineExceptions).toHaveLength(1)
    expect(
      armorField.find('[data-test="tank-reference-field-exception"]').text(),
    ).toContain('Exception mentions AF.')
    expect(detail.text()).not.toMatch(/[†‡]|&dagger/)
  })

  it('renders armor as a 3x2 grid with armored, zero, unarmored, and partial states', async () => {
    const armored = mountDetailDatum(
      vehicle(
        'v-armor-grid',
        {
          name: 'Grid Tank',
          armor: makeArmor(
            {
              frontHull: 8,
              frontTurret: 8,
              sideHull: 3,
              sideTurret: 4,
              rearHull: 3,
              rearTurret: 4,
            },
            { rawAf: '8/3', rawTa: '-F/+SR' },
          ),
        },
        'Grid Tank',
      ),
    )
    const armorField = armored.find(
      '[data-test="tank-reference-field"][data-field-key="armor"]',
    )
    expect(armorField.find('[data-test="tank-reference-armor-status"]').text()).toBe('Armored')
    const grid = armorField.find('[data-test="tank-reference-armor-grid"]')
    expect(grid.element.tagName).toBe('TABLE')
    expect(
      grid.findAll('thead th').map((header) => header.text()),
    ).toEqual(['Aspect', 'Front', 'Side', 'Rear'])
    expect(grid.findAll('tbody th').map((header) => header.text())).toEqual(['Hull', 'Turret'])
    const cells = grid.findAll('[data-test="tank-reference-armor-cell"]')
    expect(cells).toHaveLength(6)
    expect(cells[0]!.text()).toContain('8')
    expect(cells[0]!.attributes('data-facing')).toBe('front')
    expect(cells[0]!.attributes('data-aspect')).toBe('hull')
    expect(cells[0]!.attributes('data-armor-state')).toBe('armored')
    expect(cells[0]!.attributes('aria-label')).toContain('Front hull')
    expect(cells[3]!.text()).toContain('8')
    expect(cells[3]!.attributes('aria-label')).toContain('8')
    const adjustments = armorField
      .findAll('[data-test="tank-reference-armor-adjustment"]')
      .map((chip) => chip.text())
    expect(adjustments).toEqual(['+SR'])

    const unarmored = mountDetailDatum(
      vehicle(
        'v-armor-unarmored',
        {
          name: 'Jeep',
          armor: makeArmor(
            {
              frontHull: null,
              frontTurret: null,
              sideHull: null,
              sideTurret: null,
              rearHull: null,
              rearTurret: null,
            },
            { status: 'unarmored', rawAf: 'u' },
          ),
        },
        'Jeep',
      ),
    )
    expect(
      unarmored.find('[data-test="tank-reference-armor-status"]').text(),
    ).toBe('Unarmored')
    const unarmoredCells = unarmored.findAll('[data-test="tank-reference-armor-cell"]')
    expect(unarmoredCells).toHaveLength(6)
    expect(unarmoredCells.every((cell) => cell.attributes('data-armor-state') === 'unarmored')).toBe(
      true,
    )
    expect(unarmoredCells[0]!.attributes('aria-label')).toContain('unarmored')

    const partial = mountDetailDatum(
      vehicle(
        'v-armor-partial',
        {
          name: 'Marder',
          armor: makeArmor(
            {
              frontHull: 4,
              frontTurret: 3,
              sideHull: 1,
              sideTurret: 1,
              rearHull: 1,
              rearTurret: null,
            },
            { status: 'partial', partialKind: 'uT', rawAf: '4/1/uT' },
          ),
        },
        'Marder',
      ),
    )
    expect(partial.find('[data-test="tank-reference-armor-status"]').text()).toBe('Partial (uT)')
    expect(partial.find('[data-test="tank-reference-armor-partial"]').text()).toContain(
      'Rear turret',
    )
    const partialCells = partial.findAll('[data-test="tank-reference-armor-cell"]')
    expect(partialCells[0]!.attributes('data-armor-state')).toBe('armored')
    expect(partialCells[5]!.attributes('data-armor-state')).toBe('partial-unarmored')
    expect(partialCells[5]!.attributes('aria-label')).toContain('partially unarmored')


  })

  it('renders structured ammunition rows with prominent depletion, availability dates, theater, and subtle unknown tokens', async () => {
    const wrapper = mountDetailDatum(
      ordnance(
        'o-ammo-detail',
        {
          name: 'Ammo Gun',
          exceptions: [makeException({ subjects: ['ammo'], text: 'Ammo exception.' })],
          ammo: [
            makeAmmoEntry('HE', {
              depletion: [
                {
                  number: 7,
                  start: { year: 1943, month: 2 },
                  end: { year: 1943, month: 12 },
                  onward: false,
                  theater: null,
                  unknown_tokens: [],
                },
                {
                  number: 8,
                  start: { year: 1944, month: null },
                  end: null,
                  onward: true,
                  theater: null,
                  unknown_tokens: [],
                },
              ],
            }),
            makeAmmoEntry('CANISTER', {
              theater: 'PTO',
              depletion: [
                {
                  number: 7,
                  start: { year: 1944, month: null },
                  end: null,
                  onward: true,
                  theater: 'PTO',
                  unknown_tokens: [],
                },
              ],
            }),
            makeAmmoEntry('WP', {
              depletion: [
                {
                  number: 6,
                  start: null,
                  end: null,
                  onward: false,
                  theater: null,
                  unknown_tokens: ['B'],
                },
              ],
              unknown_tokens: ['B'],
            }),
          ],
        },
        'Ammo Gun',
      ),
    )
    const ammoField = wrapper.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    const entries = ammoField.findAll('[data-test="tank-reference-ammo-entry"]')
    expect(entries).toHaveLength(3)
    expect(entries[0]!.attributes('data-ammo-type')).toBe('HE')
    expect(entries[0]!.find('[data-test="tank-reference-ammo-type"]').text()).toBe('HE')
    const schedules = entries[0]!.findAll('[data-test="tank-reference-ammo-schedule"]')
    expect(schedules).toHaveLength(2)
    expect(schedules[0]!.find('[data-test="tank-reference-ammo-depletion"]').text()).toBe('7')
    expect(schedules[0]!.find('[data-test="tank-reference-ammo-availability"]').text()).toBe(
      'Feb 1943 – Dec 1943',
    )
    expect(schedules[1]!.find('[data-test="tank-reference-ammo-depletion"]').text()).toBe('8')
    expect(schedules[1]!.find('[data-test="tank-reference-ammo-availability"]').text()).toBe(
      '1944 – onward',
    )
    expect(entries[1]!.find('[data-test="tank-reference-ammo-theater"]').text()).toBe('PTO')
    expect(
      entries[2]!.findAll('[data-test="tank-reference-ammo-unknown"]').map((chip) => chip.text()),
    ).toEqual(['unparsed: B', 'unparsed: B'])
    expect(ammoField.find('[data-test="tank-reference-field-exception"]').text()).toContain(
      'Ammo exception.',
    )
    expect(ammoField.text()).not.toContain('|')
    expect(wrapper.find('[data-test="tank-reference-detail"]').text()).not.toContain('|')
  })

  it('renders RF-targeted exceptions inline only beside the primary RF field', async () => {
    const wrapper = mountDetailDatum(
      vehicle(
        'v-rf-exception',
        {
          name: 'RF Tank',
          rf: { from: 1.3, to: null },
          rf_notes: 'See {{A:RF}}.',
          exceptions: [makeException({ subjects: ['rf'], text: 'RF exception.' })],
        },
        'RF Tank',
      ),
    )
    const rfField = wrapper.find('[data-test="tank-reference-field"][data-field-key="rf"]')
    const rfNotesField = wrapper.find(
      '[data-test="tank-reference-field"][data-field-key="rf_notes"]',
    )
    expect(rfField.find('[data-test="tank-reference-field-exception"]').text()).toContain(
      'RF exception.',
    )
    expect(rfNotesField.text()).toContain('RF')
    expect(rfNotesField.find('[data-test="tank-reference-field-exception"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-exception"]').text()).toContain(
      'RF exception.',
    )
  })

  it('renders smoke dispensers and close defense as structured usage stats with date windows', async () => {
    const wrapper = mountDetailDatum(
      vehicle(
        'v-usage-detail',
        {
          name: 'Smoke Tank',
          smoke_dispensers: {
            discharger: {
              usage: 5,
              from: null,
              to: null,
            },
            mortar: null,
            pots: null,
            close_defense: {
              usage: 7,
              from: { year: 1944, month: null },
              to: { year: 1944, month: 12 },
            },
          },
          exceptions: [
            makeException({ subjects: ['smoke_dispensers'], text: 'Smoke exception.' }),
          ],
        },
        'Smoke Tank',
      ),
    )
    const snField = wrapper.find('[data-test="tank-reference-field"][data-field-key="sn"]')
    const sn = snField.find('[data-test="tank-reference-usage"]')
    expect(sn.attributes('data-usage-code')).toBe('sN')
    expect(sn.find('[data-test="tank-reference-usage-code"]').text()).toBe('sN')
    expect(sn.find('[data-test="tank-reference-usage-value"]').text()).toBe('7')
    expect(sn.find('[data-test="tank-reference-usage-availability"]').text()).toBe(
      'from 1944 to Dec 1944',
    )
    expect(sn.text()).toContain('sN 7 from 1944 to Dec 1944')
    expect(snField.find('[data-test="tank-reference-field-exception"]').text()).toContain(
      'Smoke exception.',
    )

    const sdField = wrapper.find('[data-test="tank-reference-field"][data-field-key="sd"]')
    expect(sdField.find('[data-test="tank-reference-usage-code"]').text()).toBe('sD')
    expect(sdField.find('[data-test="tank-reference-usage-value"]').text()).toBe('5')
    expect(sdField.find('[data-test="tank-reference-usage-availability"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-field"][data-field-key="sm"]').exists()).toBe(
      false,
    )
    expect(wrapper.find('[data-test="tank-reference-field"][data-field-key="sp"]').exists()).toBe(
      false,
    )
  })

  it('renders features as readable chips while preserving weapon and machine-gun readability', async () => {
    const wrapper = mountDetailDatum(
      vehicle(
        'v-features-detail',
        {
          name: 'Feature Tank',
          weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
          ife: 10,
          machine_guns: {
            bmg: {
              fp: '2',
              optional: true,
              markers: ['dagger'],
            },
            cmg: {
              fp: '4',
              optional: true,
              rear_fp: 2,
              rear_optional: true,
            },
            aamg: {
              rear_fp: 2,
            },
          },
          features: makeFeatures({
            qsu: true,
            gyrostabilizer: true,
            ap_tk: 12,
            limbered_fire: '20, 2 ROF',
            portage_capacity: 9,
          }),
          exceptions: [makeException({ subjects: ['features'], text: 'Feature exception.' })],
        },
        'Feature Tank',
      ),
    )
    const featuresField = wrapper.find('[data-test="tank-reference-field"][data-field-key="features"]')
    const chips = featuresField.findAll('[data-test="tank-reference-feature-chip"]')
    expect(chips.map((chip) => chip.text())).toEqual([
      'QSU',
      'Gyrostabilizer',
      'AP TK# 12',
      'LF [20, 2 ROF]',
    ])
    expect(featuresField.text()).not.toContain('9PP')
    const portageField = wrapper.find('[data-test="tank-reference-field"][data-field-key="ppt"]')
    expect(portageField.text()).toContain('9PP')
    expect(featuresField.find('[data-test="tank-reference-field-exception"]').text()).toContain(
      'Feature exception.',
    )

    const weaponField = wrapper.find('[data-test="tank-reference-field"][data-field-key="weapon"]')
    expect(weaponField.text()).toContain('75L')
    const ifeField = wrapper.find('[data-test="tank-reference-field"][data-field-key="ife"]')
    expect(ifeField.text()).toContain('10')
    const bmgField = wrapper.find('[data-test="tank-reference-field"][data-field-key="bmg"]')
    expect(bmgField.text()).toContain('BMG')
    expect(bmgField.text()).toContain('2 (optional, markers: dagger)')
    const cmgField = wrapper.find('[data-test="tank-reference-field"][data-field-key="cmg"]')
    expect(cmgField.text()).toContain('4 OptR2 (optional)')
    const aamgField = wrapper.find('[data-test="tank-reference-field"][data-field-key="aamg"]')
    expect(aamgField.text()).toContain('R2')
    expect(wrapper.find('[data-test="tank-reference-group-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-group-note-refs"]').exists()).toBe(false)

    const ordWrapper = mountDetailDatum(
      ordnance('o-portage-detail', {
        name: 'Portage Gun',
        features: makeFeatures({ portage_cost: 5, portage_cost_dismounted: 3 }),
      }, 'Portage Gun'),
    )
    const ordChips = ordWrapper
      .find('[data-test="tank-reference-field"][data-field-key="features"]')
      .findAll('[data-test="tank-reference-feature-chip"]')
    expect(ordChips.map((chip) => chip.text())).toEqual(['5PP (3PP dm)'])
  })

  it('renders movement, crew, breakdown, IFE, and towing structures with zeros visible and absent fields hidden', async () => {
    const wrapper = mountDetailDatum(
      vehicle(
        'v-hardware-detail',
        {
          name: 'Hardware Tank',
          ife: 12,
          machine_guns: { bmg: null, cmg: null, aamg: null },
          smoke_dispensers: {
            discharger: null,
            mortar: null,
            pots: null,
            close_defense: null,
          },
          movement: {
            mp: 12,
            ground_pressure: 'high',
            red_mp: true,
            as_truck: true,
            amphibious_mp: 3,
          },
          crew: { survival: 0, brew_up: true, passenger_only_cs: true },
          breakdown: { b: 11, x: 12, r: 2, low_ammo: true, for_flamethrower: true },
          towing_number: { value: 10, from: datePoint(1944), to: null },
          ammo: [],
          features: makeFeatures(),
          secondary_weapon: null,
          rof: null,
          note: null,
        },
        'Hardware Tank',
      ),
    )
    const field = (key: string) =>
      wrapper.find(`[data-test="tank-reference-field"][data-field-key="${key}"]`)
    expect(field('mp').text()).toContain('12')
    expect(field('gp').text()).toContain('High')
    expect(field('red_mp').text()).toContain('Yes')
    expect(field('as_truck').text()).toContain('Yes')
    expect(field('amphibious_mp').text()).toContain('3')
    expect(field('cs').text()).toContain('0')
    expect(field('brew_up').text()).toContain('Yes')
    expect(field('passenger_only_cs').text()).toContain('Yes')
    expect(field('b').text()).toContain('11 (Low Ammo, Flamethrower)')
    expect(field('x').text()).toContain('12')
    expect(field('r').text()).toContain('R2')
    expect(field('ife').text()).toContain('12')
    expect(field('t').text()).toContain('10 from 1944')

    const leanWrapper = mountDetailDatum(
      vehicle(
        'v-lean-detail',
        {
          name: 'Lean Tank',
          ife: null,
          machine_guns: { bmg: null, cmg: null, aamg: null },
          smoke_dispensers: {
            discharger: null,
            mortar: null,
            pots: null,
            close_defense: null,
          },
          movement: {
            mp: null,
            ground_pressure: 'normal',
            red_mp: false,
            as_truck: false,
            amphibious_mp: null,
          },
          crew: { survival: null, brew_up: false, passenger_only_cs: false },
          breakdown: { b: null, x: null, r: null },
          towing_number: null,
          ammo: [],
          features: makeFeatures(),
          secondary_weapon: null,
          rof: null,
          note: null,
        },
        'Lean Tank',
      ),
    )
    const leanField = (key: string) =>
      leanWrapper.find(`[data-test="tank-reference-field"][data-field-key="${key}"]`)
    expect(leanField('gp').text()).toContain('Normal')
    for (const key of [
      'mp',
      'red_mp',
      'as_truck',
      'amphibious_mp',
      'cs',
      'brew_up',
      'passenger_only_cs',
      'b',
      'x',
      'r',
      'ife',
      't',
    ]) {
      expect(leanField(key).exists()).toBe(false)
    }
  })

  it('shows zero size and zero armor values while omitting absent optional fields', async () => {
    const wrapper = mountDetailDatum(
      vehicle(
        'v-zero-detail',
        {
          name: 'Zero Tank',
          target_size: makeTargetSize(0),
          armor: makeArmor({
            frontHull: 0,
            frontTurret: 0,
            sideHull: 0,
            sideTurret: 0,
            rearHull: 0,
            rearTurret: 0,
          }),
          ammo: [],
          features: makeFeatures(),
          smoke_dispensers: {
            discharger: null,
            mortar: null,
            pots: null,
            close_defense: null,
          },
          breakdown: { b: null, x: null, r: null },
          rof: null,
          counters: null,
          dates: unitDates(null, null, ''),
          bpv: null,
          rf: null,
          rf_notes: null,
          secondary_weapon: null,
          note: null,
        },
        'Zero Tank',
      ),
    )
    const sizeField = wrapper.find('[data-test="tank-reference-field"][data-field-key="size"]')
    expect(sizeField.text()).toContain('Average (0)')
    const armorCells = wrapper.findAll('[data-test="tank-reference-armor-cell"]')
    expect(armorCells).toHaveLength(6)
    expect(armorCells.every((cell) => cell.text().includes('0'))).toBe(true)
    expect(armorCells.every((cell) => cell.attributes('data-af') === '0')).toBe(true)
    for (const key of ['ammo', 'features', 'sd', 'sm', 'sp', 'sn', 'sa', 'b', 'x', 'r', 'ife', 'rof']) {
      expect(
        wrapper.find(`[data-test="tank-reference-field"][data-field-key="${key}"]`).exists(),
      ).toBe(false)
    }
    expect(wrapper.find('[data-test="tank-reference-group-metadata"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-group-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-group-note-refs"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-group-exceptions"]').exists()).toBe(false)
  })

  it('renders front and back counter images side by side in the detail header', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    const counters = wrapper.find('[data-test="tank-reference-counters"]')
    const vehicleImage = wrapper.find('[data-test="tank-reference-counter-image"]')
    const vehicleBack = wrapper.find('[data-test="tank-reference-counter-image-back"]')
    expect(vehicleImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther\.png$/,
    )
    expect(vehicleImage.attributes('alt')).toBe('Panther counter')
    expect(vehicleBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther_back\.png$/,
    )
    expect(vehicleBack.attributes('alt')).toBe('Panther back counter')
    expect(counters.element.firstElementChild).toBe(vehicleImage.element)
    expect(counters.element.lastElementChild).toBe(vehicleBack.element)

    // No front image: front hides, the expected back still shows from slug, and absent metadata is hidden.
    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-m4"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    expect(
      wrapper.find('[data-test="tank-reference-counter-image-back"]').attributes('src'),
    ).toMatch(/\/api\/images\/asl\/core\/units\/us_m4_sherman_back\.png$/)
    expect(wrapper.find('details[data-test="tank-reference-group-metadata"]').exists()).toBe(false)

    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()
    const ordnanceImage = wrapper.find('[data-test="tank-reference-counter-image"]')
    const ordnanceBack = wrapper.find('[data-test="tank-reference-counter-image-back"]')
    expect(ordnanceImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/us_bazooka\.png$/,
    )
    expect(ordnanceBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/us_bazooka_back\.png$/,
    )
    expect(ordnanceImage.attributes('alt')).toBe('Bazooka counter')
    expect(ordnanceBack.attributes('alt')).toBe('Bazooka back counter')
  })

  it('hides failed front/back counter images and resets error state on unit or filename change', async () => {
    const { wrapper, pinia } = await setupSurface()
    await clickTypeFilter(wrapper, 'vehicle')

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="tank-reference-counter-image"]').trigger('error')
    await nextTick()
    expect(wrapper.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    expect(
      wrapper.find('[data-test="tank-reference-counter-image-back"]').attributes('src'),
    ).toMatch(/german_panther_back\.png$/)

    await wrapper.find('[data-test="tank-reference-counter-image-back"]').trigger('error')
    await nextTick()
    expect(wrapper.find('[data-test="tank-reference-counter-image-back"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-detail"] img').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-counters"]').exists()).toBe(false)

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()
    const nextImage = wrapper.find('[data-test="tank-reference-counter-image"]')
    const nextBack = wrapper.find('[data-test="tank-reference-counter-image-back"]')
    expect(nextImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia\.png$/,
    )
    expect(nextBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia_back\.png$/,
    )

    // Same unit id with a changed counter filename also resets the failed state.
    await nextImage.trigger('error')
    await nextTick()
    expect(wrapper.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    const unit = wrapper.findComponent(TankUnitDetail).props('unit') as import('@/tools/tank/types').AslUnit
    const direct = mount(TankUnitDetail, {
      props: { unit },
      global: { plugins: [pinia] },
    })
    await nextTick()
    await direct.find('[data-test="tank-reference-counter-image"]').trigger('error')
    await nextTick()
    expect(direct.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    await direct.setProps({
      unit: { ...unit, counterImage: 'british_stuart_iiia_v2.png' },
    })
    await nextTick()
    const renamed = direct.find('[data-test="tank-reference-counter-image"]')
    expect(renamed.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia_v2\.png$/,
    )
  })

  it('shows the expected back counter from slug even without a front filename and hides failed images cleanly', async () => {
    const { pinia } = await setupSurface()
    const slugOnlyDatum = vehicle(
      'v-back-only',
      {
        name: 'Back Only',
        nation: 'german',
        slug: 'german_back_only',
        counter_image: null,
      },
      'Back Only',
    )
    const unit = parseAslUnit(slugOnlyDatum)
    if (!unit) throw new Error('expected parsed unit')
    const direct = mount(TankUnitDetail, {
      props: { unit },
      global: { plugins: [pinia] },
    })
    await nextTick()
    expect(direct.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    const back = direct.find('[data-test="tank-reference-counter-image-back"]')
    expect(back.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_back_only_back\.png$/,
    )
    expect(back.attributes('alt')).toBe('Back Only back counter')

    await back.trigger('error')
    await nextTick()
    expect(direct.find('[data-test="tank-reference-counter-image-back"]').exists()).toBe(false)
    expect(direct.find('[data-test="tank-reference-counters"]').exists()).toBe(false)

    await direct.setProps({ unit: { ...unit, slug: 'german_back_only_v2' } })
    await nextTick()
    const resetBack = direct.find('[data-test="tank-reference-counter-image-back"]')
    expect(resetBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_back_only_v2_back\.png$/,
    )

    await direct.setProps({
      unit: { ...unit, slug: '', counterImage: 'custom_front.png' },
    })
    await nextTick()
    expect(
      direct.find('[data-test="tank-reference-counter-image"]').attributes('src'),
    ).toMatch(/\/api\/images\/asl\/core\/units\/custom_front\.png$/)
    expect(
      direct.find('[data-test="tank-reference-counter-image-back"]').attributes('src'),
    ).toMatch(/\/api\/images\/asl\/core\/units\/custom_front_back\.png$/)

    await direct.setProps({ unit: { ...unit, slug: '', counterImage: null } })
    await nextTick()
    expect(direct.find('[data-test="tank-reference-counters"]').exists()).toBe(false)
  })

  it('renders ordnance groups with structured metadata, notes, refs, and field-labeled exceptions', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'ordnance')

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()

    const detail = wrapper.find('[data-test="tank-reference-detail"]')
    expect(
      detail
        .findAll('[data-test^="tank-reference-group-"]')
        .map((section) => section.attributes('data-test')),
    ).toEqual([
      'tank-reference-group-weapon',
      'tank-reference-group-metadata',
      'tank-reference-group-note',
      'tank-reference-group-note-refs',
      'tank-reference-group-exceptions',
    ])
    const metadata = detail.find('details[data-test="tank-reference-group-metadata"]')
    expect(metadata.attributes('open')).toBeUndefined()
    expect(
      metadata
        .findAll('[data-test="tank-reference-field"]')
        .map((field) => field.attributes('data-field-key')),
    ).toEqual(['counters', 'dates', 'bpv', 'rf'])
    const csizeField = detail.find(
      '[data-test="tank-reference-field"][data-field-key="csize"]',
    )
    expect(csizeField.text()).toContain('60*')
    expect(csizeField.text()).toContain('no AP')

    const ammo = detail.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    expect(ammo.text()).toContain('SMOKE')
    const features = detail.find('[data-test="tank-reference-field"][data-field-key="features"]')
    expect(features.text()).toContain('QSU')
    expect(detail.find('[data-test="tank-reference-group-note"]').text()).toContain('Intro note.')
    const refChip = detail.find('[data-test="tank-reference-note-ref"]')
    expect(refChip.find('a[data-rule-number="H.2.0.14"]').text()).toBe('Rule H.2.0.14')
    const exception = detail.find('[data-test="tank-reference-exception"]')
    expect(exception.text()).toContain('Smoke dispensers')
    expect(exception.text()).toContain('Smoke note.')
    expect(detail.findAll('[data-test="tank-reference-field-exception"]')).toHaveLength(0)
    expect(detail.text()).not.toMatch(/[†‡]|&dagger/)
  })

  it('supports back navigation with list and detail pane hooks', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')

    expect(wrapper.find('[data-test="tank-reference-layout"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-reference-list-pane"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-reference-detail-pane"]').exists()).toBe(true)

    const row = wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
    await row.trigger('click')
    await nextTick()
    expect(store.reference.selectedUnitId).toBe('v-panther')
    expect(row.attributes('data-selected')).toBe('true')
    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(true)

    const back = wrapper.find('[data-test="tank-reference-back"]')
    expect(back.attributes('aria-label')).toBe('Back to unit list')
    await back.trigger('click')
    await nextTick()
    expect(store.reference.selectedUnitId).toBeNull()
    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-reference-detail-empty"]').exists()).toBe(true)
    expect(
      wrapper
        .find('[data-test="tank-reference-row"][data-unit-id="v-panther"]')
        .attributes('data-selected'),
    ).toBe('false')
  })

  it('keeps the selected list row visible with scrollIntoView', async () => {
    const { wrapper } = await setupSurface()
    const scrollSpy = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(() => {})
    await clickTypeFilter(wrapper, 'vehicle')

    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()
    await flushPromises()

    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' })
    scrollSpy.mockRestore()
  })

  it('keeps a dense list of hundreds of rows lightweight with fixed lazy thumbnails and fallbacks', async () => {
    const denseItems: GameDatum[] = Array.from({ length: 240 }, (_, index) => {
      const suffix = String(index).padStart(3, '0')
      const nation = index % 3 === 0 ? 'german' : index % 3 === 1 ? 'us' : 'british'
      return vehicle(
        `v-dense-${suffix}`,
        {
          nation,
          name: `Dense Tank ${suffix}`,
          slug: `dense_${suffix}`,
          counter_image: index % 2 === 0 ? `dense_${suffix}.png` : null,
          type: 'MT',
        },
        `Dense Tank ${suffix}`,
      )
    })
    const { wrapper } = await setupSurface({ items: denseItems })
    await clickTypeFilter(wrapper, 'vehicle')

    expect(wrapper.find('[data-test="tank-reference-count"]').text()).toBe('240 units')
    expect(wrapper.findAll('[data-test="tank-reference-row"]')).toHaveLength(240)
    const images = wrapper.findAll('[data-test="tank-reference-row-thumbnail"]')
    const fallbacks = wrapper.findAll('[data-test="tank-reference-row-fallback"]')
    expect(images).toHaveLength(120)
    expect(fallbacks).toHaveLength(120)
    expect(images.every((image) => image.attributes('loading') === 'lazy')).toBe(true)

    await wrapper.find('[data-test="tank-reference-nation"]').setValue('german')
    expect(rowNames(wrapper)).toHaveLength(80)
  })

  it('reveals a Super Search target unit in Reference from Calculator with stale filters cleared', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper.find('[data-test="tank-reference-search"]').setValue('stuart')
    await wrapper.find('[data-test="tank-reference-nation"]').setValue('british')
    store.setActiveView('calculator')
    await nextTick()
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(true)

    store.setTargetUnit('o-bazooka')
    await nextTick()

    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect((wrapper.find('[data-test="tank-reference-search"]').element as HTMLInputElement).value).toBe(
      '',
    )
    expect(
      wrapper.find('[data-test="tank-reference-type-vehicle"]').attributes('aria-pressed'),
    ).toBe('false')
    expect(
      (wrapper.find('[data-test="tank-reference-nation"]').element as HTMLSelectElement).value,
    ).toBe('')
    expect(wrapper.find('[data-test="tank-reference-detail-name"]').text()).toBe('Bazooka')
  })

  it('persists filters and selection across closing and reopening the tool surface', async () => {
    const { wrapper, open } = await setupSurface()
    const store = useTankToolStore()
    vi.useFakeTimers()

    await wrapper.find('[data-test="tank-reference-search"]').setValue('stuart')
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()
    await wrapper.find('[data-test="tank-reference-nation"]').setValue('british')
    expect(rowNames(wrapper)).toEqual(['Stuart III(a)', 'Super Stuart'])
    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    await nextTick()

    expect((wrapper.find('[data-test="tank-reference-search"]').element as HTMLInputElement).value).toBe(
      'stuart',
    )
    expect((wrapper.find('[data-test="tank-reference-nation"]').element as HTMLSelectElement).value).toBe(
      'british',
    )
    expect(store.reference.searchQuery).toBe('stuart')
    expect(store.reference.nation).toBe('british')
    expect(store.reference.selectedUnitId).toBe('v-stuart')
    expect(wrapper.find('[data-test="tank-reference-detail-name"]').text()).toBe('Stuart III(a)')
  })

  it('sets a unit as firer from a row quick action, stays in Reference, and does not select the row', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')

    const item = wrapper.find(
      '[data-test="tank-reference-row-item"][data-unit-id="v-panther"]',
    )
    const firer = item.find('[data-test="tank-reference-set-firer"]')
    const target = item.find('[data-test="tank-reference-set-target"]')
    expect(firer.attributes('aria-label')).toBe('Set Panther as firer')
    expect(firer.attributes('title')).toBe('Set Panther as firer')
    expect(target.attributes('aria-label')).toBe('Set Panther as target')
    expect(target.attributes('disabled')).toBeUndefined()

    await firer.trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBeNull()
    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(false)
    expect(store.calculator.attackerId).toBe('v-panther')
    expect(store.calculator.ammo).toBe('AP')
    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(false)

    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('calculator')
    expect(
      (wrapper.find('[data-test="tank-calculator-attacker-picker-input"]').element as HTMLInputElement)
        .value,
    ).toBe('Panther')
  })

  it('sets a vehicle as target from a row quick action, stays in Reference, and does not select the row', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')

    const item = wrapper.find('[data-test="tank-reference-row-item"][data-unit-id="v-m4"]')
    const target = item.find('[data-test="tank-reference-set-target"]')
    expect(target.attributes('aria-label')).toBe('Set M4 Sherman as target')
    expect(target.attributes('title')).toBe('Set M4 Sherman as target')

    await target.trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBeNull()
    expect(store.calculator.targetId).toBe('v-m4')
    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(false)

    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('calculator')
    expect(
      (wrapper.find('[data-test="tank-calculator-target-picker-input"]').element as HTMLInputElement)
        .value,
    ).toBe('M4 Sherman')
  })

  it('disables the target quick action on ordnance with an accessible reason while keeping firer available', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'ordnance')

    const item = wrapper.find('[data-test="tank-reference-row-item"][data-unit-id="o-bazooka"]')
    const target = item.find('[data-test="tank-reference-set-target"]')
    const firer = item.find('[data-test="tank-reference-set-firer"]')

    expect(target.attributes('disabled')).toBeDefined()
    expect(target.attributes('aria-label')).toContain('Bazooka')
    expect(target.attributes('aria-label')).toContain('vehicles only')
    expect(target.attributes('title')).toContain('vehicles only')
    expect(firer.attributes('disabled')).toBeUndefined()
    expect(firer.attributes('aria-label')).toBe('Set Bazooka as firer')

    await firer.trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBeNull()
    expect(store.calculator.attackerId).toBe('o-bazooka')
    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(false)
  })

  it('offers the same quick actions in the detail header without back or selection side effects', async () => {
    const { wrapper } = await setupSurface()
    const store = useTankToolStore()
    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()

    const detail = wrapper.find('[data-test="tank-reference-detail"]')
    const firer = detail.find('[data-test="tank-reference-set-firer"]')
    const target = detail.find('[data-test="tank-reference-set-target"]')
    expect(firer.attributes('aria-label')).toBe('Set Panther as firer')
    expect(target.attributes('aria-label')).toBe('Set Panther as target')
    expect(target.attributes('disabled')).toBeUndefined()

    await target.trigger('click')
    await nextTick()

    expect(store.reference.selectedUnitId).toBe('v-panther')
    expect(store.calculator.targetId).toBe('v-panther')
    expect(store.activeView).toBe('reference')
    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator"]').exists()).toBe(false)
  })

  it('disables detail header target action on ordnance with the accessible reason', async () => {
    const { wrapper } = await setupSurface()
    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]')
      .trigger('click')
    await nextTick()

    const detail = wrapper.find('[data-test="tank-reference-detail"]')
    const target = detail.find('[data-test="tank-reference-set-target"]')
    expect(target.attributes('disabled')).toBeDefined()
    expect(target.attributes('aria-label')).toContain('Ordnance')
    expect(target.attributes('aria-label')).toContain('vehicles only')
  })
})

function releasedVehicle(snapshotId: string, stableId: string, name: string): GameDatum {
  return makeGameDatum(snapshotId, {
    game_datum_id: stableId,
    module_id: 'core',
    type: 'vehicle',
    slug: stableId,
    name,
    content: makeVehicleContent({
      id: stableId,
      name,
      nation: 'german',
      slug: stableId,
    }) as unknown as Record<string, unknown>,
  })
}

function releasedOrdnance(snapshotId: string, stableId: string, name: string): GameDatum {
  return makeGameDatum(snapshotId, {
    game_datum_id: stableId,
    module_id: 'core',
    type: 'ordnance',
    slug: stableId,
    name,
    content: makeOrdnanceContent({
      id: stableId,
      name,
      nation: 'us',
      slug: stableId,
    }) as unknown as Record<string, unknown>,
  })
}

describe('Tank Tool Reference proofreading', () => {
  beforeEach(() => {
    localStorage.clear()
    contentSource.reset()
    useOnline().online.value = true
    installViewportMatchMedia(1600)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function seedReleasedTankReader(
    options: { proofread?: boolean; viewReleased?: boolean; mode?: 'draft' | 'release' } = {},
  ) {
    const pinia = createPinia()
    setActivePinia(pinia)
    const releasedUnits = [
      releasedVehicle('snap-panther', 'datum-panther', 'Panther'),
      releasedOrdnance('snap-bazooka', 'datum-bazooka', 'Bazooka'),
    ]
    const draftUnits = [
      vehicle('datum-panther', { name: 'Panther', nation: 'german', slug: 'datum-panther' }, 'Panther'),
      ordnance('datum-bazooka', { name: 'Bazooka', nation: 'us', slug: 'datum-bazooka' }, 'Bazooka'),
    ]
    await contentSource.seedSystem({
      id: 'sys1',
      slug: 'asl',
      modules: [
        {
          id: 'core',
          slug: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: {
            'content.view_draft': true,
            'content.view_released': options.viewReleased ?? true,
            'content.proofread': options.proofread ?? true,
          },
        } as unknown as Record<string, unknown>,
      ],
    })
    contentSource.seedReleasedContent({ moduleId: 'core', gameData: releasedUnits })
    contentSource.seedDraftContent({ moduleId: 'core', gameData: draftUnits })
    const contentStore = useContentStore()
    await contentStore.fetchManifest('sys1')
    useReaderContextStore().setSourceMode('sys1', options.mode ?? 'release')
    contentStore.initializeSourceMode()
    await contentStore.fetchGameData('sys1', 'core')

    const open = ref(true)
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
    return { wrapper, pinia, contentStore }
  }

  async function seedProofreadStatus(
    threshold: number,
    proofreads: Record<string, { count: number; me: boolean }>,
  ): Promise<void> {
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold, proofreads } },
    })
    await useProofreadStore().fetchStatus('sys1')
  }

  it('shows the shared toggle for Released Vehicle and Ordnance records using stable game_datum ids', async () => {
    const { wrapper } = await seedReleasedTankReader()
    await seedProofreadStatus(4, {
      'game_datum:datum-panther': { count: 1, me: false },
      'game_datum:datum-bazooka': { count: 4, me: true },
    })

    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="datum-panther"]')
      .trigger('click')
    await nextTick()

    let detail = wrapper.find('[data-test="tank-reference-detail"]')
    let toggle = detail.findComponent(ProofreadToggle)
    expect(toggle.exists()).toBe(true)
    expect(toggle.props('entityType')).toBe('game_datum')
    expect(toggle.props('entityId')).toBe('datum-panther')
    let button = toggle.find('button')
    expect(button.text()).toBe('1')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-label')).toBe('Add proofread mark')
    expect(button.attributes('data-proofread-band')).toBe('red')

    await clickTypeFilter(wrapper, 'ordnance')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="datum-bazooka"]')
      .trigger('click')
    await nextTick()

    detail = wrapper.find('[data-test="tank-reference-detail"]')
    toggle = detail.findComponent(ProofreadToggle)
    expect(toggle.exists()).toBe(true)
    expect(toggle.props('entityType')).toBe('game_datum')
    expect(toggle.props('entityId')).toBe('datum-bazooka')
    button = toggle.find('button')
    expect(button.text()).toBe('4')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Remove proofread mark')
    expect(button.attributes('data-proofread-band')).toBe('green')
  })

  it('hides the toggle in Draft view even when the module grants proofreading', async () => {
    const { wrapper } = await seedReleasedTankReader({ mode: 'draft' })

    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="datum-panther"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-reference-detail-name"]').text()).toBe('Panther')
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    expect(wrapper.find('[data-proofread-band]').exists()).toBe(false)
  })

  it('hides the toggle when the caller lacks content.proofread', async () => {
    const { wrapper } = await seedReleasedTankReader({ proofread: false })

    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="datum-panther"]')
      .trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(true)
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    expect(wrapper.find('[data-proofread-band]').exists()).toBe(false)
  })

  it('hides the toggle when the module lacks Released visibility', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    await contentSource.seedSystem({
      id: 'sys1',
      slug: 'asl',
      modules: [
        {
          id: 'core',
          slug: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: {
            'content.view_released': false,
            'content.proofread': true,
          },
        } as unknown as Record<string, unknown>,
      ],
    })
    useReaderContextStore().setSourceMode('sys1', 'release')
    useContentStore().initializeSourceMode()
    const unit = parseAslUnit(releasedVehicle('snap-panther', 'datum-panther', 'Panther'))
    if (!unit) throw new Error('expected parsed unit')

    const wrapper = mount(TankUnitDetail, {
      props: { unit },
      global: { plugins: [pinia] },
    })

    expect(wrapper.find('[data-test="tank-reference-detail"]').exists()).toBe(true)
    expect(wrapper.findComponent(ProofreadToggle).exists()).toBe(false)
    expect(wrapper.find('[data-proofread-band]').exists()).toBe(false)
  })

  it('adds and removes the caller mark for the selected Vehicle via POST and DELETE', async () => {
    const { wrapper } = await seedReleasedTankReader()
    await seedProofreadStatus(3, {})
    contentSource.respondTo('post', '/systems/sys1/proofreads', {
      ok: true,
      data: {
        data: {
          threshold: 3,
          proofreads: { 'game_datum:datum-panther': { count: 1, me: true } },
        },
      },
    })

    await clickTypeFilter(wrapper, 'vehicle')
    await wrapper
      .find('[data-test="tank-reference-row"][data-unit-id="datum-panther"]')
      .trigger('click')
    await nextTick()

    let button = wrapper
      .find('[data-test="tank-reference-detail"]')
      .findComponent(ProofreadToggle)
      .find('button')
    expect(button.text()).toBe('0')
    expect(button.attributes('aria-label')).toBe('Add proofread mark')

    await button.trigger('click')
    await flushPromises()

    expect(contentSource.writes('post')[0]?.body).toEqual({
      entity_type: 'game_datum',
      entity_id: 'datum-panther',
    })
    button = wrapper
      .find('[data-test="tank-reference-detail"]')
      .findComponent(ProofreadToggle)
      .find('button')
    expect(button.text()).toBe('1')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Remove proofread mark')

    contentSource.respondTo('del', '/systems/sys1/proofreads/game_datum/datum-panther', {
      ok: true,
      data: undefined,
    })
    contentSource.respondTo('get', '/systems/sys1/proofreads', {
      ok: true,
      data: { data: { threshold: 3, proofreads: {} } },
    })
    await button.trigger('click')
    await flushPromises()

    expect(contentSource.writes('del')[0]?.url).toBe(
      '/systems/sys1/proofreads/game_datum/datum-panther',
    )
    button = wrapper
      .find('[data-test="tank-reference-detail"]')
      .findComponent(ProofreadToggle)
      .find('button')
    expect(button.text()).toBe('0')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-label')).toBe('Add proofread mark')
  })

  it.each([
    [0, 'red', 'text-red-500'],
    [2, 'yellow', 'text-yellow-500'],
    [3, 'yellow', 'text-yellow-500'],
    [4, 'green', 'text-green-500'],
  ])(
    'colors the selected Vehicle count %i against threshold 4 as %s',
    async (count, band, colorClass) => {
      const { wrapper } = await seedReleasedTankReader()
      await seedProofreadStatus(4, {
        'game_datum:datum-panther': { count, me: false },
      })

      await clickTypeFilter(wrapper, 'vehicle')
      await wrapper
        .find('[data-test="tank-reference-row"][data-unit-id="datum-panther"]')
        .trigger('click')
      await nextTick()

      const toggle = wrapper
        .find('[data-test="tank-reference-detail"]')
        .findComponent(ProofreadToggle)
      const button = toggle.find('button')
      const countLabel = toggle.find('span')
      expect(button.text()).toBe(String(count))
      expect(button.attributes('data-proofread-band')).toBe(band)
      expect(countLabel.classes()).toContain(colorClass)
      expect(button.classes()).not.toContain(colorClass)
    },
  )
})
