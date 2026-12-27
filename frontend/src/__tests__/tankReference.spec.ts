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
import TankUnitDetail from '@/components/tank/TankUnitDetail.vue'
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
  unitDates,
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
      note: 'Fast<br><b>medium</b> tank. See {{L:H.2.0.14}}.',
      rf_notes: 'See {{A:RF}}.',
      note_refs: [
        makeNoteRef({
          rule: 'H.2.0.2',
          letter: 'B',
          link: '{{L:H.2.0.2#B}}',
          superscripts: ['1'],
          dagger: true,
        }),
        makeNoteRef({
          rule: 'H.2.0.19',
          letter: 'S',
          link: '{{L:H.2.0.19#S}}',
        }),
        makeNoteRef({
          rule: 'H.2.0.14',
          letter: null,
          link: '{{L:H.2.0.14}}',
          superscripts: ['F'],
        }),
        makeNoteRef({
          rule: 'H.2.0.7',
          letter: 'G',
          link: '{{L:H.2.0.7#G}}',
          struck: true,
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
      dates: unitDates(null, null, ''),
      counters: null,
      bpv: null,
      rf: null,
      rf_notes: null,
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

  it('selects a vehicle with compact header, no Identity group, collapsed metadata, and safe notes/exceptions', async () => {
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
    expect(detail.find('[data-test="tank-reference-detail-nation"]').text()).toBe('German')
    expect(detail.find('[data-test="tank-reference-detail-type"]').text()).toBe('MT')
    expect(detail.text().match(/German/g)).toHaveLength(1)
    expect(detail.find('[data-test="tank-reference-group-identity"]').exists()).toBe(false)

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
    expect(metadata.exists()).toBe(true)
    expect(metadata.attributes('open')).toBeUndefined()
    expect(metadata.find('summary').text()).toContain('Metadata')
    expect(metadata.find('summary').classes()).toContain('min-h-8')
    expect(
      metadata
        .findAll('[data-test="tank-reference-field"]')
        .map((field) => field.attributes('data-field-key')),
    ).toEqual(['counters', 'dates', 'bpv', 'rf', 'rf_notes'])
    expect(metadata.find('[data-field-key="counters"]').text()).toContain('4')
    expect(metadata.find('[data-field-key="dates"]').text()).toContain('43-45')
    expect(metadata.find('[data-field-key="bpv"]').text()).toContain('40')
    expect(metadata.find('[data-field-key="rf"]').text()).toContain('1.3')
    expect(
      metadata.find('[data-field-key="rf_notes"] [data-acronym-term="RF"]').exists(),
    ).toBe(true)
    expect(metadata.find('[data-rule-context]').exists()).toBe(true)

    // Empty optional fields are omitted; normalized armor and ammo are shown.
    const fieldKeys = detail
      .findAll('[data-test="tank-reference-field"]')
      .map((field) => field.attributes('data-field-key'))
    expect(fieldKeys).toContain('armor')
    expect(fieldKeys).toContain('ammo')
    expect(fieldKeys).not.toContain('sa')
    expect(fieldKeys).not.toContain('name')
    expect(fieldKeys).not.toContain('nation')
    expect(fieldKeys).not.toContain('type')
    const armorField = detail.find('[data-test="tank-reference-field"][data-field-key="armor"]')
    expect(armorField.find('dt').text()).toBe('Armor')
    expect(armorField.text()).toContain('Armored')
    expect(armorField.text()).toContain('Front H8/T11')
    const amField = detail.find('[data-test="tank-reference-field"][data-field-key="ammo"]')
    expect(amField.text()).toContain('APCR')
    expect(amField.text()).toContain('1941')

    // Specific note prose renders in its own titled section via safe RuleContent.
    const noteSection = detail.find('[data-test="tank-reference-group-note"]')
    expect(noteSection.find('h4').text()).toBe('Unit Note')
    expect(noteSection.find('[data-test="tank-reference-rule-content"]').attributes('data-rule-context')).toBe(
      'core',
    )
    expect(noteSection.find('br').exists()).toBe(true)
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
    expect(chips[3]!.classes()).toContain('line-through')
    expect(chips[3]!.attributes('aria-label')).toContain('struck through')
    expect(chips[4]!.find('a').exists()).toBe(false)
    expect(chips[4]!.text()).toContain('Note P')
    expect(refsSection.find('[data-rule-context]').exists()).toBe(true)
    expect(noteB.classes()).toContain('min-h-8')

    // Exceptions render beside the affected field and in the titled Exceptions section.
    const exceptionsSection = detail.find('[data-test="tank-reference-group-exceptions"]')
    expect(exceptionsSection.find('h4').text()).toBe('Exceptions')
    const exceptionItems = exceptionsSection.findAll('[data-test="tank-reference-exception"]')
    expect(exceptionItems).toHaveLength(2)
    expect(exceptionItems[0]!.attributes('data-exception-fields')).toBe('armor')
    expect(exceptionItems[0]!.text()).toContain('Armor')
    expect(exceptionItems[0]!.text()).toContain('Exception mentions AF.')
    expect(exceptionItems[0]!.find('[data-acronym-term="AF"]').exists()).toBe(true)
    expect(exceptionItems[1]!.attributes('data-exception-fields')).toBe('general')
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

  it('renders front and back counter images side by side in the detail header without list thumbnails', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    expect(root.find('[data-test="tank-reference-row"] img').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    const counters = root.find('[data-test="tank-reference-counters"]')
    expect(counters.exists()).toBe(true)
    expect(counters.classes()).toContain('flex')
    const vehicleImage = root.find('[data-test="tank-reference-counter-image"]')
    const vehicleBack = root.find('[data-test="tank-reference-counter-image-back"]')
    expect(vehicleImage.exists()).toBe(true)
    expect(vehicleImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther\.png$/,
    )
    expect(vehicleImage.attributes('alt')).toBe('Panther counter')
    expect(vehicleBack.exists()).toBe(true)
    expect(vehicleBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/german_panther_back\.png$/,
    )
    expect(vehicleBack.attributes('alt')).toBe('Panther back counter')
    expect(counters.element.firstElementChild).toBe(vehicleImage.element)
    expect(counters.element.lastElementChild).toBe(vehicleBack.element)

    // No counter image present: both front and back hide, and absent metadata is hidden.
    await root.find('[data-test="tank-reference-row"][data-unit-id="v-m4"]').trigger('click')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-counter-image-back"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-counters"]').exists()).toBe(false)
    expect(root.find('details[data-test="tank-reference-group-metadata"]').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()
    const ordnanceImage = root.find('[data-test="tank-reference-counter-image"]')
    const ordnanceBack = root.find('[data-test="tank-reference-counter-image-back"]')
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
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-panther"]').trigger('click')
    await nextTick()
    await root.find('[data-test="tank-reference-counter-image"]').trigger('error')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-counter-image-back"]').exists()).toBe(true)

    await root.find('[data-test="tank-reference-counter-image-back"]').trigger('error')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image-back"]').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-detail"] img').exists()).toBe(false)
    expect(root.find('[data-test="tank-reference-counters"]').exists()).toBe(false)

    await root.find('[data-test="tank-reference-row"][data-unit-id="v-stuart"]').trigger('click')
    await nextTick()
    const nextImage = root.find('[data-test="tank-reference-counter-image"]')
    const nextBack = root.find('[data-test="tank-reference-counter-image-back"]')
    expect(nextImage.exists()).toBe(true)
    expect(nextBack.exists()).toBe(true)
    expect(nextImage.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia\.png$/,
    )
    expect(nextBack.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia_back\.png$/,
    )

    // Same unit id with a changed counter filename also resets the failed state.
    await nextImage.trigger('error')
    await nextTick()
    expect(root.find('[data-test="tank-reference-counter-image"]').exists()).toBe(false)
    const unit = wrapper.findComponent(TankUnitDetail).props('unit') as import('@/types/asl').AslUnit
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
    expect(renamed.exists()).toBe(true)
    expect(renamed.attributes('src')).toMatch(
      /\/api\/images\/asl\/core\/units\/british_stuart_iiia_v2\.png$/,
    )
  })

  it('renders ordnance groups with structured metadata, notes, refs, and field-labeled exceptions', async () => {
    const { wrapper } = await setupSurface()
    const root = reference(wrapper)

    await root.find('[data-test="tank-reference-row"][data-unit-id="o-bazooka"]').trigger('click')
    await nextTick()

    const detail = root.find('[data-test="tank-reference-detail"]')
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
    expect(detail.find('[data-test="tank-reference-group-identity"]').exists()).toBe(false)
    const metadata = detail.find('details[data-test="tank-reference-group-metadata"]')
    expect(metadata.exists()).toBe(true)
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
    expect(refChip.find('a[data-rule-number="H.2.0.14"]').exists()).toBe(true)
    expect(refChip.find('a[data-rule-number="H.2.0.14"]').text()).toBe('Rule H.2.0.14')
    const exception = detail.find('[data-test="tank-reference-exception"]')
    expect(exception.text()).toContain('Smoke dispensers')
    expect(exception.text()).toContain('Smoke note.')
    expect(detail.findAll('[data-test="tank-reference-field-exception"]')).toHaveLength(0)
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
