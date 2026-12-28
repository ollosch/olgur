import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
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
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/stores/tankTool'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeGameDatum, makeRule } from './helpers/fakeContentSource'
import {
  dateRange,
  makeAmmoEntry,
  makeArmor,
  makeFeatures,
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
    content: makeVehicleContent({
      id,
      name,
      dates: dateRange(1944, 1945),
      weight: 30,
      ...content,
    }) as unknown as Record<string, unknown>,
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
    },
    'Panther',
  ),
  vehicle(
    'v-target',
    {
      nation: 'german',
      name: 'Panzer IV',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Panzer IV',
  ),
  vehicle(
    'v-big',
    {
      nation: 'german',
      name: 'Big Target',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(3, '3'),
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Big Target',
  ),
  vehicle(
    'v-superheavy',
    {
      nation: 'german',
      name: 'Super Heavy',
      dates: dateRange(1944, 1945),
      target_size: makeTargetSize(2),
      armor: makeArmor({
        frontHull: 18,
        frontTurret: 18,
        sideHull: 18,
        sideTurret: 18,
        rearHull: 18,
        rearTurret: 18,
      }),
      weapon: makeWeapon({  display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Super Heavy',
  ),
  vehicle(
    'v-range-exception',
    {
      nation: 'german',
      name: 'Long-Range Tank',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 6,
        frontTurret: 6,
        sideHull: 3,
        sideTurret: 3,
        rearHull: 3,
        rearTurret: 3,
      }),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      exceptions: [
        {
          subjects: ['weapon'],
          text: 'The MA may fire only at a target within its rear VCA.',
        },
      ],
    },
    'Long-Range Tank',
  ),
  vehicle(
    'v-override-gyro',
    {
      nation: 'french',
      name: 'AM Dodge(a)',
      dates: dateRange(1941, 1942, 6),
      target_size: makeTargetSize(0),
      th_color: 'black',
      armor: makeArmor({
        frontHull: 1,
        frontTurret: 1,
        sideHull: 1,
        sideTurret: 1,
        rearHull: 1,
        rearTurret: 1,
      }),
      weapon: makeWeapon({ display: '37', caliber_mm: 37, barrel: null, gun_type: 't' }),
      features: makeFeatures({ gyrostabilizer: true }),
      exceptions: [
        {
          subjects: ['weapon'],
          text: 'The MA uses black TH# unless captured.',
        },
      ],
    },
    'AM Dodge(a)',
  ),
  vehicle(
    'v-unusable',
    {
      nation: 'german',
      name: 'Halftrack',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 2,
        frontTurret: 2,
        sideHull: 1,
        sideTurret: 1,
        rearHull: 1,
        rearTurret: 1,
      }),
      weapon: makeWeapon({
        display: 'CMG',
        caliber_mm: null,
        barrel: null,
        kind: 'mg',
        gun_type: 't',
      }),
    },
    'Halftrack',
  ),
  vehicle(
    'v-ife',
    {
      nation: 'german',
      name: 'PzKpfw IIA',
      dates: dateRange(1939, 1942),
      target_size: makeTargetSize(-1),
      armor: makeArmor({
        frontHull: 1,
        frontTurret: 1,
        sideHull: 1,
        sideTurret: 1,
        rearHull: 1,
        rearTurret: 1,
      }),
      weapon: makeWeapon({  display: '20L', caliber_mm: 20, barrel: 'long', gun_type: 't' }),
      ife: 4,
      features: makeFeatures(),
    },
    'PzKpfw IIA',
  ),
  ordnance(
    'o-bazooka',
    {
      nation: 'us',
      name: 'Bazooka',
      ammo: [
        makeAmmoEntry('HEAT', {  }),
        makeAmmoEntry('SMOKE', {  }),
      ],
      features: makeFeatures({ qsu: true }),
    },
    'Bazooka',
  ),
  ordnance(
    'o-mtr',
    {
      nation: 'german',
      name: '5cm leGrW 36',
      type: 'MTR',
      weapon: makeWeapon({
        display: '50*',
        caliber_mm: 50,
        barrel: 'short',
        no_ap: true,
        mount: 'non_turreted',
        gun_type: 'nt'
      }),
      dates: dateRange(1936, 1945),
      features: makeFeatures({ portage_cost: 5 }),
    },
    '5cm leGrW 36',
  ),
  ordnance(
    'o-atr',
    {
      nation: 'german',
      name: 'Panzerfaust',
      weapon: makeWeapon({
        display: 'ATR',
        caliber_mm: null,
        barrel: null,
        kind: 'atr',
      }),
      features: makeFeatures(),
    },
    'Panzerfaust',
  ),
]

async function setupTab() {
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
      } as unknown as Record<string, unknown>,
    ],
  })
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    moduleId: 'core',
    items: [
      makeRule('rule-c33', { module_id: 'core', number: 'C.3.3', title: 'C.3.3', content: 'Rule.' }),
      makeRule('rule-c51', { module_id: 'core', number: 'C.5.1', title: 'C.5.1', content: 'Rule.' }),
      makeRule('rule-c59', { module_id: 'core', number: 'C.5.9', title: 'C.5.9', content: 'Rule.' }),
      makeRule('rule-c62', { module_id: 'core', number: 'C.6.2', title: 'C.6.2', content: 'Rule.' }),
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

  const store = useTankToolStore()
  store.setActiveTab('to-hit')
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
  return { wrapper, open, pinia, store, contentStore }
}

function tab(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[data-test="tank-to-hit"]')
}

function byTest(wrapper: ReturnType<typeof mount>, test: string) {
  return tab(wrapper).find(`[data-test="${test}"]`)
}

function existsByTest(wrapper: ReturnType<typeof mount>, test: string): boolean {
  return byTest(wrapper, test).exists()
}

async function selectAttacker(wrapper: ReturnType<typeof mount>, id: string) {
  await byTest(wrapper, 'tank-to-hit-attacker-select').setValue(id)
  await nextTick()
}

async function selectTarget(wrapper: ReturnType<typeof mount>, id: string) {
  await byTest(wrapper, 'tank-to-hit-target-select').setValue(id)
  await nextTick()
}

async function clickTest(wrapper: ReturnType<typeof mount>, test: string) {
  await byTest(wrapper, test).trigger('click')
  await nextTick()
}

async function setTestValue(
  wrapper: ReturnType<typeof mount>,
  test: string,
  value: string | number,
) {
  await byTest(wrapper, test).setValue(String(value))
  await nextTick()
}

describe('Tank Tool To Hit tab', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('prefills per-unit TH colour override and gyrostabilizer, preserving runtime colour rules', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-override-gyro')
    expect(store.toHit.profile).toMatchObject({
      attackerId: 'v-override-gyro',
      stabilized: true,
      thColor: 'black',
    })
    expect(byTest(wrapper, 'tank-to-hit-stabilized').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'th-color-derivation').text()).toContain('override')
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('black')

    // Captured/non-qualified runtime rules override the per-unit black override to red.
    await clickTest(wrapper, 'condition-captured')
    expect(store.toHit.profile.thColor).toBe('red')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('red')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')

    await clickTest(wrapper, 'condition-captured')
    await clickTest(wrapper, 'condition-non-qualified')
    expect(store.toHit.profile.thColor).toBe('red')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('red')
    await clickTest(wrapper, 'condition-non-qualified')

    expect(store.toHit.conditions).toMatchObject({ captured: false, nonQualified: false })
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.toHit.profile.stabilized).toBe(true)
    expect(byTest(wrapper, 'result-drm-total').text()).toContain('+4')
    expect(existsByTest(wrapper, 'result-special-dice-note')).toBe(false)

    await clickTest(wrapper, 'tank-to-hit-target-type-area')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('disabled')).toBeDefined()
  })

  it('withholds a To Hit result for an applicable unmodeled unit exception', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-range-exception')
    const unavailable = byTest(wrapper, 'tank-to-hit-result-unavailable')
    expect(unavailable.exists()).toBe(true)
    expect(unavailable.attributes('data-exception-refusal')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-unavailable-reason').text()).toContain(
      'The MA may fire only at a target within its rear VCA.',
    )
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain(
      'The MA may fire only at a target within its rear VCA.',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)
    expect(store.toHit.profile.attackerId).toBe('v-range-exception')

    await selectAttacker(wrapper, 'v-override-gyro')
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
  })

  it('renders manual profile fields and requires an explicit TH colour before a result', async () => {
    const { wrapper, store } = await setupTab()

    expect(tab(wrapper).exists()).toBe(true)
    expect(tab(wrapper).find('h2').text()).toBe('To Hit')
    expect(byTest(wrapper, 'tank-to-hit-attacker-select').element).toHaveProperty('value', '')
    expect(byTest(wrapper, 'tank-to-hit-profile').exists()).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)

    expect(byTest(wrapper, 'tank-to-hit-barrel-none').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-gun-type-nt').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-weapon-kind-gun').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-ammo-AP').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-stabilized').attributes('aria-pressed')).toBe('false')

    await setTestValue(wrapper, 'tank-to-hit-caliber', 75)
    await clickTest(wrapper, 'tank-to-hit-barrel-long')
    await clickTest(wrapper, 'tank-to-hit-gun-type-t')
    await clickTest(wrapper, 'tank-to-hit-stabilized')
    await clickTest(wrapper, 'tank-to-hit-ammo-HE')

    expect(store.toHit.profile).toMatchObject({
      attackerId: null,
      caliberMm: 75,
      barrel: 'long',
      gunType: 't',
      stabilized: true,
      weaponKind: 'gun',
      ammo: 'HE',
      thColor: null,
    })
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(true)

    await clickTest(wrapper, 'tank-to-hit-th-color-black')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(store.toHit.profile.thColor).toBe('black')
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'result-final-th').text()).toContain('Roll 2d6 ≤ 10')
    expect(byTest(wrapper, 'result-probability').text()).toBe('91.7%')
  })

  it('auto-fills from a selected unit, shows overrides non-destructively, resets, and manual clears colour', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')

    expect(store.toHit.profile).toMatchObject({
      attackerId: 'v-panther',
      caliberMm: 75,
      barrel: 'long',
      gunType: 't',
      stabilized: false,
      weaponKind: 'gun',
      ammo: 'AP',
      thColor: 'black',
    })
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'th-color-verify').text()).toContain('A.25')
    expect(existsByTest(wrapper, 'tank-to-hit-override-state')).toBe(false)

    await clickTest(wrapper, 'tank-to-hit-ammo-APCR')
    expect(store.toHit.profile.ammo).toBe('APCR')
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('Ammo')

    // Unrelated changes do not wipe profile overrides.
    await setTestValue(wrapper, 'tank-to-hit-range', 13)
    await selectTarget(wrapper, 'v-target')
    await clickTest(wrapper, 'condition-buttoned-up')
    expect(store.toHit.profile.ammo).toBe('APCR')
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('Ammo')

    await clickTest(wrapper, 'tank-to-hit-reset-profile')
    expect(store.toHit.profile.ammo).toBe('AP')
    expect(store.toHit.profile.attackerId).toBe('v-panther')
    expect(existsByTest(wrapper, 'tank-to-hit-override-state')).toBe(false)

    await selectAttacker(wrapper, '')
    expect(store.toHit.profile.attackerId).toBeNull()
    expect(store.toHit.profile.thColor).toBeNull()
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(true)
  })

  it('prefills TH colour from the unit, allows override, and forces red for Area', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('false')

    await clickTest(wrapper, 'tank-to-hit-th-color-red')
    expect(store.toHit.profile.thColor).toBe('red')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('TH colour')

    await clickTest(wrapper, 'tank-to-hit-target-type-area')
    expect(store.toHit.targetType).toBe('area')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'th-color-area-note').text()).toContain('red')
    await setTestValue(wrapper, 'tank-to-hit-range', 1)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
  })

  it('disables and clears illegal Area firing statuses and rejects Area with Bounding Fire', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.toHit.conditions.firingStatus).toBe('bounding-fire')
    expect(byTest(wrapper, 'bounding-mp-gt3').text()).toContain('> 3 MP')

    await clickTest(wrapper, 'tank-to-hit-target-type-area')
    expect(store.toHit.targetType).toBe('area')
    expect(store.toHit.conditions.firingStatus).toBe('normal')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'firing-status-area-reason').text()).toContain(
      'Area Target Type cannot use Bounding First Fire or Motion Fire.',
    )

    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.toHit.conditions.firingStatus).toBe('normal')

    // Forcing the illegal combination through the store makes the engine unavailable.
    store.toHit.conditions.firingStatus = 'motion-fire'
    await nextTick()
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain(
      'Area Target Type cannot be used with Bounding First Fire or Motion Fire.',
    )

    await setTestValue(wrapper, 'tank-to-hit-range', 1)
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    await clickTest(wrapper, 'firing-status-normal')
    expect(store.toHit.conditions.firingStatus).toBe('normal')
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
  })

  it('disables Deliberate Immobilization when Acquisition is selected or the unit has IFE', async () => {
    const { wrapper, store } = await setupTab()
    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    await clickTest(wrapper, 'acquired--1')
    expect(store.toHit.conditions.acquired).toBe('-1')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain(
      'Acquisition',
    )

    await clickTest(wrapper, 'acquired-none')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeUndefined()

    await selectAttacker(wrapper, 'v-ife')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain('IFE')
  })

  it('forces Area target type for a mortar attacker with a clear note', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'o-mtr')

    expect(store.toHit.profile).toMatchObject({
      attackerId: 'o-mtr',
      caliberMm: 50,
      barrel: 'short',
      weaponKind: 'gun',
      ammo: 'HE',
      thColor: 'red',
    })
    expect(store.toHit.targetType).toBe('area')
    expect(byTest(wrapper, 'tank-to-hit-target-type-area').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-target-type-vehicle').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-to-hit-target-type-infantry').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'target-type-mortar-note').text()).toContain('Area Target Type')
    expect(byTest(wrapper, 'tank-to-hit-target-select').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    // Default range 0 is the firer's own hex, which Area fire forbids.
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain(
      "Area Target Type cannot be used within the firer's own hex",
    )
    expect(byTest(wrapper, 'target-type-area-range-warning').text()).toContain(
      'choose a range of at least 1 hex',
    )

    await setTestValue(wrapper, 'tank-to-hit-range', 1)
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
  })

  it('disables unavailable ammo for a unit and allows overriding it', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'o-bazooka')

    expect(store.toHit.profile.ammo).toBe('HEAT')
    expect(byTest(wrapper, 'tank-to-hit-ammo-AP').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-to-hit-ammo-SMOKE').attributes('disabled')).toBeUndefined()
    expect(byTest(wrapper, 'tank-to-hit-ammo-note').text().toLowerCase()).toContain('not listed')
    expect(byTest(wrapper, 'tank-to-hit-ammo-override').attributes('aria-pressed')).toBe('false')

    await clickTest(wrapper, 'tank-to-hit-ammo-AP')
    expect(store.toHit.profile.ammo).toBe('HEAT')

    await clickTest(wrapper, 'tank-to-hit-ammo-override')
    expect(byTest(wrapper, 'tank-to-hit-ammo-override').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-ammo-AP').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'tank-to-hit-ammo-AP')
    expect(store.toHit.profile.ammo).toBe('AP')
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain('AP ammunition')

    await selectAttacker(wrapper, '')
    expect(byTest(wrapper, 'tank-to-hit-ammo-AP').attributes('disabled')).toBeUndefined()
    expect(existsByTest(wrapper, 'tank-to-hit-ammo-override')).toBe(false)
  })

  it('shows unusable-gun reasons for non-numeric main armaments', async () => {
    const { wrapper } = await setupTab()

    await selectAttacker(wrapper, 'v-unusable')
    expect(byTest(wrapper, 'tank-to-hit-unusable-reason').text()).toContain('machine gun')

    await selectAttacker(wrapper, 'o-atr')
    expect(byTest(wrapper, 'tank-to-hit-unusable-reason').text()).toContain('ATR/LATW')
  })

  it('updates range, colour, ammo, and auto target size metrics', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(store.toHit.targetId).toBe('v-target')
    expect(store.toHit.targetSize).toBe(0)
    expect(byTest(wrapper, 'result-basic-th').text()).toContain('10')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('black')
    expect(byTest(wrapper, 'result-c4-total').text()).toBe('0')
    expect(byTest(wrapper, 'result-modified-th').text()).toBe('10')
    expect(byTest(wrapper, 'result-drm-total').text()).toBe('0')
    expect(byTest(wrapper, 'result-final-th').text()).toContain('Roll 2d6 ≤ 10')
    expect(byTest(wrapper, 'result-probability').text()).toBe('91.7%')

    await clickTest(wrapper, 'range-increment')
    expect(store.toHit.range).toBe(6)
    await setTestValue(wrapper, 'tank-to-hit-range', 13)
    expect(store.toHit.range).toBe(13)
    expect(byTest(wrapper, 'result-basic-th').text()).toContain('8')
    expect(byTest(wrapper, 'result-c4-total').text()).toBe('+1')
    expect(byTest(wrapper, 'result-modified-th').text()).toBe('9')

    await clickTest(wrapper, 'tank-to-hit-th-color-red')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('red')

    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    await clickTest(wrapper, 'tank-to-hit-ammo-override')
    await clickTest(wrapper, 'tank-to-hit-ammo-SMOKE')
    expect(byTest(wrapper, 'result-c4-total').text()).toBe('+2')

    await selectTarget(wrapper, 'v-panther')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    await clickTest(wrapper, 'tank-to-hit-th-color-black')
    await clickTest(wrapper, 'tank-to-hit-ammo-AP')
    expect(store.toHit.targetSize).toBe(1)
    expect(byTest(wrapper, 'result-drm-total').text()).toBe('+1')
    expect(byTest(wrapper, 'result-final-th').text()).toContain('Roll 2d6 ≤ 9')
    expect(byTest(wrapper, 'result-probability').text()).toBe('83.3%')
  })

  it('keeps firing status single-choice and shows Bounding Fire continuous-LOS MP options', async () => {
    const { wrapper, store } = await setupTab()

    expect(byTest(wrapper, 'firing-status-normal').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(false)

    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.toHit.conditions.firingStatus).toBe('bounding-fire')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'firing-status-normal').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(true)
    expect(byTest(wrapper, 'bounding-mp-gt3').attributes('aria-pressed')).toBe('true')

    await clickTest(wrapper, 'bounding-mp-2.5-3')
    expect(store.toHit.conditions.boundingMpSpent).toBe('2.5-3')
    expect(byTest(wrapper, 'bounding-mp-2.5-3').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'bounding-mp-gt3').attributes('aria-pressed')).toBe('false')

    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.toHit.conditions.firingStatus).toBe('motion-fire')
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(true)

    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(false)
    expect(byTest(wrapper, 'firing-status-afph-stationary').attributes('aria-pressed')).toBe('true')

    await clickTest(wrapper, 'firing-status-normal')
    expect(store.toHit.conditions.firingStatus).toBe('normal')
  })

  it('disables conflicting firer controls with short plain reasons', async () => {
    const { wrapper, store } = await setupTab()

    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(byTest(wrapper, 'condition-ca-changed').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-ca-changed').element.closest('[data-test="conditions-firer"]')?.textContent).toContain('Not with Bounding First Fire')

    await clickTest(wrapper, 'firing-status-normal')
    expect(byTest(wrapper, 'condition-ca-changed').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'condition-ca-changed')
    expect(store.toHit.conditions.caChanged).toBe(true)
    expect(store.toHit.conditions.caHexspines).toBe(1)
    await clickTest(wrapper, 'ca-hexspines-increment')
    expect(store.toHit.conditions.caHexspines).toBe(2)
    await clickTest(wrapper, 'condition-in-firer-terrain')
    expect(store.toHit.conditions.inFirerTerrain).toBe(true)

    await clickTest(wrapper, 'condition-pinned')
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-firer').text()).toContain('Not with Pinned firer')

    await clickTest(wrapper, 'condition-pinned')
    await clickTest(wrapper, 'condition-intensive-fire')
    expect(store.toHit.conditions.intensiveFire).toBe(true)
    expect(byTest(wrapper, 'condition-pinned').attributes('disabled')).toBeDefined()

    await clickTest(wrapper, 'condition-intensive-fire')
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-firer').text()).toContain('Not in the Advance Fire Phase')
  })

  it('validates Deliberate Immobilization from target armor and chosen-ammo Basic TK#', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'condition-deliberate-immobilization')
    expect(store.toHit.conditions.deliberateImmobilization).toBe(true)
    expect(byTest(wrapper, 'tank-to-hit-result-notes').text()).toContain('Hull hit only')
    expect(byTest(wrapper, 'tank-to-hit-result').text()).toContain('5')

    await setTestValue(wrapper, 'tank-to-hit-range', 7)
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain('6 hexes or less')

    await clickTest(wrapper, 'condition-deliberate-immobilization')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeUndefined()

    await setTestValue(wrapper, 'tank-to-hit-range', 7)
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain('6 hexes or less')

    await selectTarget(wrapper, 'v-superheavy')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain('Basic TK# (17)')
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain('18')

    await clickTest(wrapper, 'tank-to-hit-ammo-APCR')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeUndefined()

    await clickTest(wrapper, 'tank-to-hit-target-type-infantry')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain('Vehicle target')
  })

  it('shows target MP options for moving vehicles and FFNAM/FFMO for moving infantry', async () => {
    const { wrapper, store } = await setupTab()
    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(byTest(wrapper, 'condition-defensive-first-fire').exists()).toBe(false)
    await clickTest(wrapper, 'condition-target-moving')
    expect(byTest(wrapper, 'condition-defensive-first-fire').exists()).toBe(true)
    expect(byTest(wrapper, 'target-mp-lte1').exists()).toBe(true)
    expect(byTest(wrapper, 'condition-ffnam').exists()).toBe(false)
    expect(byTest(wrapper, 'condition-ffmo').exists()).toBe(false)
    expect(byTest(wrapper, 'target-mp-lte1').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('Defensive First Fire')

    await clickTest(wrapper, 'condition-defensive-first-fire')
    await clickTest(wrapper, 'target-mp-lte3')
    expect(store.toHit.conditions.targetMpSpent).toBe('lte3')
    expect(byTest(wrapper, 'target-mp-lte3').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'target-mp-lte1')
    expect(store.toHit.conditions.targetMpSpent).toBe('lte1')

    await clickTest(wrapper, 'tank-to-hit-target-type-infantry')
    expect(byTest(wrapper, 'condition-ffnam').exists()).toBe(true)
    expect(byTest(wrapper, 'condition-ffmo').exists()).toBe(true)
    expect(byTest(wrapper, 'target-mp-lte1').exists()).toBe(false)
    expect(byTest(wrapper, 'condition-ffnam').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'condition-ffnam')
    await clickTest(wrapper, 'condition-ffmo')
    expect(store.toHit.conditions.ffnam).toBe(true)
    expect(store.toHit.conditions.ffmo).toBe(true)
    expect(byTest(wrapper, 'result-drm-total').text()).toBe('-2')

    await clickTest(wrapper, 'condition-hazardous-movement')
    expect(store.toHit.conditions.hazardousMovement).toBe(true)
    expect(store.toHit.conditions.targetMoving).toBe(false)
    expect(store.toHit.conditions.ffnam).toBe(false)
    expect(store.toHit.conditions.ffmo).toBe(false)
    expect(byTest(wrapper, 'condition-target-moving').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('Hazardous Movement')
  })

  it('enforces Hull Down/TEM, Bore-sighted/Acquired, and Case E conflicts', async () => {
    const { wrapper, store } = await setupTab()
    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    await clickTest(wrapper, 'tem-increment')
    expect(store.toHit.conditions.tem).toBe(1)
    expect(byTest(wrapper, 'condition-hull-down').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('Not with TEM')
    await clickTest(wrapper, 'tem-decrement')
    expect(store.toHit.conditions.tem).toBe(0)
    expect(byTest(wrapper, 'condition-hull-down').attributes('disabled')).toBeUndefined()

    await clickTest(wrapper, 'condition-hull-down')
    expect(store.toHit.conditions.hullDown).toBe(true)
    expect(byTest(wrapper, 'tem-input').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('Hull Down')
    await clickTest(wrapper, 'condition-hull-down')

    await clickTest(wrapper, 'acquired--1')
    expect(store.toHit.conditions.acquired).toBe('-1')
    expect(byTest(wrapper, 'condition-bore-sighted').attributes('disabled')).toBeDefined()
    await clickTest(wrapper, 'acquired-none')
    await clickTest(wrapper, 'condition-bore-sighted')
    expect(store.toHit.conditions.boreSighted).toBe(true)
    expect(byTest(wrapper, 'acquired--1').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'acquired--2').attributes('disabled')).toBeDefined()

    await clickTest(wrapper, 'condition-bore-sighted')
    await clickTest(wrapper, 'condition-same-hex')
    expect(store.toHit.conditions.sameHex).toBe(true)
    expect(byTest(wrapper, 'condition-bore-sighted').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('fire within hex')

    await clickTest(wrapper, 'condition-hindrance-increment')
    expect(store.toHit.conditions.hindrance).toBe(1)
    expect(byTest(wrapper, 'hindrance-input').attributes('aria-label')).toBe('Hindrance')
  })

  it('shows result metrics, warnings without clearing inputs, and nonstandard target size flag', async () => {
    const { wrapper, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-big')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(store.toHit.targetSize).toBe(3)
    expect(byTest(wrapper, 'tank-to-hit-target-size-warning').text()).toContain('-2')
    expect(byTest(wrapper, 'tank-to-hit-target-size-warning').text()).toContain('+2')
    expect(byTest(wrapper, 'tank-to-hit-warnings').text()).toContain('Non-standard target size +3')
    expect(store.toHit.targetSize).toBe(3)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'result-drm-total').text()).toBe('+3')
    expect(byTest(wrapper, 'result-final-th').text()).toContain('Roll 2d6 ≤ 7')

    await clickTest(wrapper, 'tank-to-hit-target-size-increment')
    expect(store.toHit.targetSize).toBe(4)
    await setTestValue(wrapper, 'tank-to-hit-target-size', '0')
    expect(store.toHit.targetSize).toBe(0)
  })

  it('shows a closed-by-default breakdown with applied rows, rule links, origins, and unmodeled note', async () => {
    const { wrapper } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)
    await clickTest(wrapper, 'condition-buttoned-up')

    expect(byTest(wrapper, 'tank-to-hit-breakdown-toggle').attributes('aria-expanded')).toBe('false')
    expect(byTest(wrapper, 'tank-to-hit-breakdown').exists()).toBe(false)

    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    expect(byTest(wrapper, 'tank-to-hit-breakdown-toggle').attributes('aria-expanded')).toBe('true')
    const breakdown = byTest(wrapper, 'tank-to-hit-breakdown')
    expect(breakdown.exists()).toBe(true)

    const rows = breakdown.findAll('[data-test="breakdown-row"]')
    expect(rows.length).toBeGreaterThanOrEqual(2)
    const c3 = rows.find((row) => row.attributes('data-source') === 'C3')
    expect(c3?.exists()).toBe(true)
    expect(c3?.text()).toContain('Basic TH#')

    const caseI = rows.find((row) => row.attributes('data-row-id') === 'case-i-buttoned-up')
    expect(caseI?.exists()).toBe(true)
    expect(caseI?.text()).toContain('+1')
    expect(caseI?.attributes('data-origin')).toBe('manual')
    expect(caseI?.text()).toContain('Manual')
    const link = caseI?.find('a[data-rule-number="C.5.9"]')
    expect(link?.exists()).toBe(true)
    expect(link?.attributes('data-rule-state')).toBe('active')

    // Unapplied/disabled cases are not listed as applied.
    expect(
      breakdown.find('[data-test="breakdown-row"][data-case-id="J"]').exists(),
    ).toBe(false)

    const note = byTest(wrapper, 'tank-to-hit-unmodeled-note').text()
    expect(note).toContain('Critical Hits')
    expect(note).toContain('Improbable Hits')
    expect(note).toContain('Multiple Hits')
    expect(note).toContain('same-hex Target Facing')
    expect(note).toContain('28LL/40LL')
    expect(note).toContain('pillbox/cave')
    expect(note).toContain('RoF/malfunction')
    expect(note).toContain('LATW')
    expect(note).toContain('exception guard')
    expect(note).not.toContain('Aerial')
    expect(note).not.toContain('Bypass')
  })

  it('toggles all C5/C6 other modifiers and enforces the bypass-equal Case N exclusion', async () => {
    const { wrapper, store } = await setupTab()
    await selectAttacker(wrapper, 'v-panther')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    const firerButtons: Array<[string, keyof typeof store.toHit.conditions]> = [
      ['condition-overstacked', 'overstacked'],
      ['condition-encircled', 'encircled'],
      ['condition-cx', 'cx'],
      ['condition-spotted-fire', 'spottedFire'],
      ['condition-bypass-tca-change', 'bypassTcaChange'],
      ['condition-bypass-tca-equal', 'bypassTcaEqual'],
      ['condition-stun', 'stun'],
      ['condition-firer-in-ocean-heavy-surf', 'firerInOceanHeavySurf'],
      ['condition-leadership', 'leadership'],
    ]
    const targetButtons: Array<[string, keyof typeof store.toHit.conditions]> = [
      ['condition-vs-overstacked-personnel', 'vsOverstackedPersonnel'],
      ['condition-vs-motorcyclist', 'vsMotorcyclist'],
      ['condition-vs-cavalry', 'vsCavalry'],
      ['condition-aerial-upper-cliff-cave', 'aerialUpperCliffCave'],
      ['condition-vs-wading-vehicle', 'vsWadingVehicle'],
      ['condition-target-in-ocean-heavy-surf', 'targetInOceanHeavySurf'],
    ]

    for (const [test, field] of firerButtons) {
      const button = byTest(wrapper, test)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.element.closest('[data-test="conditions-firer"]')).not.toBeNull()
      expect(button.classes()).toContain('min-h-8')
      await clickTest(wrapper, test)
      expect(store.toHit.conditions[field]).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      await clickTest(wrapper, test)
      expect(store.toHit.conditions[field]).toBe(false)
    }
    for (const [test, field] of targetButtons) {
      const button = byTest(wrapper, test)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.element.closest('[data-test="conditions-target"]')).not.toBeNull()
      expect(button.classes()).toContain('min-h-8')
      await clickTest(wrapper, test)
      expect(store.toHit.conditions[field]).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      await clickTest(wrapper, test)
      expect(store.toHit.conditions[field]).toBe(false)
    }

    await clickTest(wrapper, 'condition-spotted-fire')
    expect(byTest(wrapper, 'result-drm-total').text()).toBe('+2')
    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    const spottedRow = tab(wrapper).find(
      '[data-test="breakdown-row"][data-row-id="spotted-fire"]',
    )
    expect(spottedRow.exists()).toBe(true)
    expect(spottedRow.attributes('data-case-id')).toBeUndefined()
    expect(spottedRow.text()).toContain('+2')
    await clickTest(wrapper, 'condition-spotted-fire')

    await clickTest(wrapper, 'condition-bypass-tca-equal')
    expect(store.toHit.conditions.bypassTcaEqual).toBe(true)
    await clickTest(wrapper, 'acquired--1')
    expect(store.toHit.conditions.acquired).toBe('-1')
    expect(store.toHit.conditions.bypassTcaEqual).toBe(false)
    expect(byTest(wrapper, 'condition-bypass-tca-equal').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-bypass-tca-equal-reason').text()).toContain('Case N')
    await clickTest(wrapper, 'condition-bypass-tca-equal')
    expect(store.toHit.conditions.bypassTcaEqual).toBe(false)

    await clickTest(wrapper, 'acquired-none')
    await clickTest(wrapper, 'condition-bypass-tca-equal')
    expect(store.toHit.conditions.bypassTcaEqual).toBe(true)
    await clickTest(wrapper, 'acquired--2')
    expect(store.toHit.conditions.acquired).toBe('-2')
    expect(store.toHit.conditions.bypassTcaEqual).toBe(false)
  })

  it('calculates from static TS To Hit data without a to-hit GameDatum table', async () => {
    const { wrapper, contentStore } = await setupTab()

    expect(contentStore.activeTables.some((datum) => datum.slug === 'to-hit')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-table-unavailable')).toBe(false)

    await selectAttacker(wrapper, 'v-panther')
    await setTestValue(wrapper, 'tank-to-hit-range', 5)

    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'result-basic-th').text()).toBe('10')
    expect(byTest(wrapper, 'result-final-th').text()).toContain('Roll 2d6 ≤ 10')
    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    expect(existsByTest(wrapper, 'tank-to-hit-breakdown')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-table-unavailable')).toBe(false)
  })

  it('uses container-query hooks, touch-sized controls, aria-pressed chips, and labelled steppers', async () => {
    const { wrapper } = await setupTab()

    const root = tab(wrapper)
    expect(root.classes()).toContain('@container/tank-to-hit')
    expect(byTest(wrapper, 'tank-to-hit-layout').classes()).toEqual(
      expect.arrayContaining(['flex-col', '@min-[720px]/tank-to-hit:flex-row']),
    )
    expect(byTest(wrapper, 'tank-attack-conditions').classes()).toContain(
      '@container/tank-conditions',
    )
    expect(byTest(wrapper, 'tank-to-hit-controls').classes()).toContain('min-w-0')

    for (const element of root.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }

    expect(byTest(wrapper, 'tank-to-hit-attacker-select').classes()).toContain('h-8')
    expect(byTest(wrapper, 'tank-to-hit-barrel-long').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'firing-status-bounding-fire').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'condition-pinned').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'condition-concealed').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'tank-to-hit-range').attributes('aria-label')).toBe('Range in hexes')
    expect(byTest(wrapper, 'range-increment').attributes('aria-label')).toBe('Increase range')
    expect(byTest(wrapper, 'tank-to-hit-target-size').attributes('aria-label')).toBe(
      'Target size',
    )
    expect(byTest(wrapper, 'tank-to-hit-caliber').attributes('aria-label')).toBe(
      'Caliber in millimetres',
    )
  })

  it('persists To Hit selections and conditions in the store across close and reopen', async () => {
    const { wrapper, open, store } = await setupTab()

    await selectAttacker(wrapper, 'v-panther')
    await selectTarget(wrapper, 'v-target')
    await setTestValue(wrapper, 'tank-to-hit-range', 12)
    await clickTest(wrapper, 'condition-buttoned-up')
    await clickTest(wrapper, 'condition-concealed')
    await clickTest(wrapper, 'condition-overstacked')
    await clickTest(wrapper, 'condition-vs-cavalry')
    await clickTest(wrapper, 'tank-to-hit-th-color-red')
    await setTestValue(wrapper, 'tank-to-hit-target-size', '2')

    expect(store.toHit).toMatchObject({
      targetId: 'v-target',
      targetSize: 2,
      range: 12,
    })

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()

    expect(byTest(wrapper, 'tank-to-hit-attacker-select').element).toHaveProperty(
      'value',
      'v-panther',
    )
    expect(byTest(wrapper, 'tank-to-hit-target-select').element).toHaveProperty(
      'value',
      'v-target',
    )
    expect(byTest(wrapper, 'tank-to-hit-range').element).toHaveProperty('value', '12')
    expect(byTest(wrapper, 'tank-to-hit-target-size').element).toHaveProperty('value', '2')
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'condition-concealed').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'condition-overstacked').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'condition-vs-cavalry').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    expect(store.toHit.conditions.buttonedUp).toBe(true)
    expect(store.toHit.conditions.concealed).toBe(true)
    expect(store.toHit.conditions.overstacked).toBe(true)
    expect(store.toHit.conditions.vsCavalry).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
  })
})
