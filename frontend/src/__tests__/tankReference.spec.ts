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
import {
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
} from './helpers/aslUnitFixtures'
import type { GameDatum } from '@/types/domain'

function vehicle(
  id: string,
  content: Partial<import('@/types/asl').NormalizedVehicle>,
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
  content: Partial<import('@/types/asl').NormalizedOrdnance>,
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
      size: makeTargetSize(1),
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
      note: 'Fast<br><b>medium</b> tank.',
      note_refs: [
        makeNoteRef({
          rule: 'H.2.0.14',
          letter: null,
          link: '{{L:H.2.0.14}}',
          superscripts: ['F'],
        }),
        makeNoteRef({ rule: null, letter: 'P', link: null }),
      ],
      exceptions: [
        makeException({ fields: ['armor'], text: 'Exception mentions {{A:AF}}.' }),
        makeException({ fields: ['general'], text: 'Raw <script>alert(1)</script> stays literal.' }),
      ],
    },
    'Panther',
  ),
  vehicle(
    'v-m4',
    {
      nation: 'us',
      name: 'M4 Sherman',
      dates: dateRange(1944, 1945),
      weapon: makeWeapon({  display: '75', caliber_mm: 75, barrel: 'none', gun_type: 't' }),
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
        makeNoteRef({ rule: 'H.2.0.14', letter: null, link: '{{L:H.2.0.14}}' }),
      ],
      exceptions: [makeException({ fields: ['smoke_dispensers'], text: 'Smoke note.' })],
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

    // Empty optional fields are omitted; normalized armor and ammo are shown.
    const fieldKeys = detail
      .findAll('[data-test="tank-reference-field"]')
      .map((field) => field.attributes('data-field-key'))
    expect(fieldKeys).toContain('armor')
    expect(fieldKeys).toContain('ammo')
    expect(fieldKeys).not.toContain('sa')
    const armorField = detail.find('[data-test="tank-reference-field"][data-field-key="armor"]')
    expect(armorField.find('dt').text()).toBe('Armor')
    expect(armorField.text()).toContain('Armored')
    expect(armorField.text()).toContain('Front H8/T11')

    const amField = detail.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    expect(amField.text()).toContain('APCR')
    expect(amField.text()).toContain('1941')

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
    expect(notesGroup.text()).toContain('Note P')
    expect(notesGroup.find('[data-test="tank-reference-field"][data-field-key="note_refs"]').exists()).toBe(
      true,
    )
    expect(
      notesGroup.find('[data-test="tank-reference-field"][data-field-key="exception_0"]').exists(),
    ).toBe(true)
    expect(detail.text()).not.toMatch(/[†‡]|&dagger/)
  })

  it('renders the selected unit counter image in the detail header without list thumbnails', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    expect(root.find('[data-test="tank-reference-row"] img').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    const vehicleImage = root.find('[data-test="tank-reference-counter-image"]')
    expect(vehicleImage.exists()).toBe(true)
    expect(vehicleImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther\.png$/,
    )
    expect(vehicleImage.attributes('alt')).toBe('Panther counter')

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-m4"]').trigger('click')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()
    const ordnanceImage = root.find('[data-test="tank-reference-counter-image"]')
    expect(ordnanceImage.exists()).toBe(true)
    expect(ordnanceImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/us_bazooka\.png$/,
    )
    expect(ordnanceImage.attributes('alt')).toBe('Bazooka counter')
  })

  it('hides a failed counter image and resets the error state on unit change', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    const image = root.find('[data-test="tank-reference-counter-image"]')
    expect(image.exists()).toBe(true)
    await image.trigger('error')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-detail"] img').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()
    const nextImage = root.find('[data-test="tank-reference-counter-image"]')
    expect(nextImage.exists()).toBe(true)
    expect(nextImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia\.png$/,
    )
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
    expect(csizeField.text()).toContain('60*')
    expect(csizeField.text()).toContain('no AP')

    const ammo = detail.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    expect(ammo.text()).toContain('SMOKE')
    const features = detail.find('[data-test="tank-reference-field"][data-field-key="features"]')
    expect(features.text()).toContain('QSU')
    const notesGroup = detail.find('[data-test="tank-reference-group-notes"]')
    expect(notesGroup.text()).toContain('Smoke note.')
    expect(notesGroup.find('a[data-rule-number="H.2.0.14"]').exists()).toBe(true)
    expect(detail.text()).not.toMatch(/[†‡]|&dagger/)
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
