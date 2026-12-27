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
import { contentSource, makeGameDatum } from './helpers/fakeContentSource'
import toHitTableFixture from './fixtures/to-hit-table.json'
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
    'v-pz4h',
    {
      nation: 'german',
      name: 'PzKpfw IVH',
      dates: dateRange(1943, 1945),
      size: makeTargetSize(0),
      armor: makeArmor(
        { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
        { rawAf: '8/3', rawTa: '-F/+SR' },
      ),
      weapon: makeWeapon({ raw: '75L', display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [
        makeAmmoEntry('APCR', {
          raw: 'A5<sup>2</sup>',
          availability: { start: { year: 1942, month: null }, end: { year: 1942, month: 12 } },
          depletion: [
            {
              number: 5,
              raw: 'A5<sup>2</sup>',
              start: { year: 1942, month: null },
              end: { year: 1942, month: 12 },
              onward: false,
              theater: null,
              date_token: '2',
              unknown_tokens: [],
            },
          ],
        }),
      ],
    },
    'PzKpfw IVH',
  ),
  vehicle(
    'v-t34',
    {
      nation: 'russian',
      name: 'T-34 M43',
      dates: dateRange(1943, 1945),
      size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 11,
        frontTurret: 11,
        sideHull: 6,
        sideTurret: 6,
        rearHull: 6,
        rearTurret: 6,
      }),
      weapon: makeWeapon({
        raw: '76L',
        display: '76L',
        caliber_mm: 76,
        barrel: 'long',
        gun_type: 'st',
        requires_buttoned_up: true,
      }),
      ammo: [
        makeAmmoEntry('APCR', {
          raw: 'A4<sup>2</sup>',
          availability: { start: { year: 1942, month: null }, end: { year: 1942, month: 12 } },
          depletion: [
            {
              number: 4,
              raw: 'A4<sup>2</sup>',
              start: { year: 1942, month: null },
              end: { year: 1942, month: 12 },
              onward: false,
              theater: null,
              date_token: '2',
              unknown_tokens: [],
            },
          ],
        }),
      ],
    },
    'T-34 M43',
  ),
  vehicle(
    'v-unusable',
    {
      nation: 'german',
      name: 'Halftrack',
      dates: dateRange(1943, 1945),
      size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 2,
        frontTurret: 2,
        sideHull: 1,
        sideTurret: 1,
        rearHull: 1,
        rearTurret: 1,
      }),
      weapon: makeWeapon({
        raw: 'CMG',
        display: 'CMG',
        caliber_mm: null,
        barrel: 'none',
        kind: 'mg',
        usable: false,
        unusable_reason: 'Main armament is a machine gun (MG), not a gun with a caliber.',
      }),
    },
    'Halftrack',
  ),
  vehicle(
    'v-bad-armor',
    {
      nation: 'german',
      name: 'Moebelwagen',
      dates: dateRange(1944, 1945),
      size: makeTargetSize(1),
      armor: makeArmor(
        { frontHull: null, frontTurret: null, sideHull: null, sideTurret: null, rearHull: null, rearTurret: null },
        {
          status: 'unsupported',
          rawAf: '6T/3T',
          rawTa: '✱',
          issues: [
            { code: 'armor-unsupported', message: 'Armor factor "6T/3T" contains an unsupported T code.' },
          ],
        },
      ),
      weapon: makeWeapon({ raw: '75L', display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Moebelwagen',
  ),
  vehicle(
    'v-empty-armor',
    {
      nation: 'german',
      name: 'Empty Armor',
      dates: dateRange(1944, 1945),
      size: makeTargetSize(0),
      armor: makeArmor(
        { frontHull: null, frontTurret: null, sideHull: null, sideTurret: null, rearHull: null, rearTurret: null },
        {
          status: 'unsupported',
          issues: [{ code: 'armor-missing', message: 'Armor factor is empty.' }],
        },
      ),
      weapon: makeWeapon({ raw: '75L', display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Empty Armor',
  ),
  ordnance(
    'o-at',
    {
      nation: 'us',
      name: '57mm AT Gun',
      weapon: makeWeapon({
        raw: '57L',
        display: '57L',
        caliber_mm: 57,
        barrel: 'long',
        mount: 'non_turreted',
        gun_type: 'nt',
      }),
      ammo: [
        makeAmmoEntry('APCR', { raw: 'A2', sources: ['special'] }),
        makeAmmoEntry('HEAT', { raw: 'H6', sources: ['special'] }),
        makeAmmoEntry('SMOKE', { raw: 's8', sources: ['special'] }),
      ],
      features: makeFeatures(),
      special_text: 'NT, A2, H6, s8',
      rof: null,
      breakdown: { number: null, low_ammo: false, flame: false },
    },
    '57mm AT Gun',
  ),
  ordnance(
    'o-bazooka',
    {
      nation: 'us',
      name: 'Bazooka',
      ammo: [
        makeAmmoEntry('HEAT', { raw: 'H6', sources: ['special'] }),
        makeAmmoEntry('SMOKE', { raw: 's8', sources: ['special'] }),
      ],
      features: makeFeatures({ qsu: true }),
      special_text: 'NT, QSU, H6, s8',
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
        raw: "<span style='text-decoration:overline'>50*</span>",
        display: '50*',
        caliber_mm: 50,
        barrel: 'short',
        no_ap: true,
        mount: 'non_turreted',
        gun_type: 'nt',
      }),
      dates: dateRange(1936, 1945),
      features: makeFeatures({ portage_points: 5 }),
      special_text: '5PP',
    },
    '5cm leGrW 36',
  ),
  ordnance(
    'o-atr',
    {
      nation: 'german',
      name: 'Panzerfaust',
      weapon: makeWeapon({
        raw: 'ATR',
        display: 'ATR',
        caliber_mm: null,
        barrel: 'none',
        kind: 'atr',
        usable: false,
        unusable_reason: 'Main armament is an ATR/LATW with no gun caliber.',
      }),
      features: makeFeatures(),
      special_text: 'NT',
    },
    'Panzerfaust',
  ),
]

function toHitTableDatum(): GameDatum {
  return makeGameDatum('table-to-hit', {
    module_id: 'core',
    type: 'table',
    slug: 'to-hit',
    name: toHitTableFixture.name,
    content: toHitTableFixture.content as unknown as Record<string, unknown>,
  })
}

async function setupTab(options: { includeTable?: boolean } = {}) {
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
    kind: 'game-data',
    moduleId: 'core',
    items: [...fixtures, ...(options.includeTable === false ? [] : [toHitTableDatum()])],
  })
  const contentStore = useContentStore()
  await contentStore.fetchGameData('sys1', 'core')

  const store = useTankToolStore()
  store.setActiveTab('kill-matrix')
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
  return wrapper.find('[data-test="tank-kill-matrix"]')
}

function byTest(wrapper: ReturnType<typeof mount>, test: string) {
  return tab(wrapper).find(`[data-test="${test}"]`)
}

function existsByTest(wrapper: ReturnType<typeof mount>, test: string): boolean {
  return byTest(wrapper, test).exists()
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

async function selectAttacker(wrapper: ReturnType<typeof mount>, id: string) {
  await setTestValue(wrapper, 'kill-matrix-attacker-select', id)
}

async function selectTarget(wrapper: ReturnType<typeof mount>, id: string) {
  await setTestValue(wrapper, 'kill-matrix-target-select', id)
}

async function setupWorkedExample(options: { includeTable?: boolean } = {}) {
  const setup = await setupTab(options)
  await selectAttacker(setup.wrapper, 'v-pz4h')
  await selectTarget(setup.wrapper, 'v-t34')
  await setTestValue(setup.wrapper, 'kill-matrix-range', '13')
  return setup
}

describe('Tank Tool Kill Matrix tab', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('filters attacker and target pickers, defaults selections, and keeps range/ammo/conditions in the store', async () => {
    const { wrapper, store } = await setupTab()

    expect(tab(wrapper).exists()).toBe(true)
    expect(tab(wrapper).find('h2').text()).toBe('Kill Matrix')

    const attackerOptions = byTest(wrapper, 'kill-matrix-attacker-select')
      .findAll('option')
      .map((option) => option.text())
    expect(attackerOptions.join(' ')).toContain('PzKpfw IVH')
    expect(attackerOptions.join(' ')).toContain('57mm AT Gun')
    expect(attackerOptions.join(' ')).toContain('Bazooka')
    expect(attackerOptions.join(' ')).not.toContain('Halftrack')
    expect(attackerOptions.join(' ')).not.toContain('5cm leGrW 36')
    expect(attackerOptions.join(' ')).not.toContain('Panzerfaust')

    const targetOptions = byTest(wrapper, 'kill-matrix-target-select')
      .findAll('option')
      .map((option) => option.text())
    expect(targetOptions.join(' ')).toContain('T-34 M43')
    expect(targetOptions.join(' ')).toContain('PzKpfw IVH')
    expect(targetOptions.join(' ')).not.toContain('57mm AT Gun')
    expect(targetOptions.join(' ')).not.toContain('Bazooka')

    expect(byTest(wrapper, 'kill-matrix-attacker-select').element).toHaveProperty('value', '')
    expect(byTest(wrapper, 'kill-matrix-target-select').element).toHaveProperty('value', '')
    expect(byTest(wrapper, 'kill-matrix-range').element).toHaveProperty('value', '0')
    expect(byTest(wrapper, 'kill-matrix-ammo-AP').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'kill-matrix-ammo-APCR').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'kill-matrix-ammo-APDS').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'kill-matrix-ammo-HEAT').attributes('aria-pressed')).toBe('false')
    expect(existsByTest(wrapper, 'kill-matrix-ammo-HE')).toBe(false)
    expect(existsByTest(wrapper, 'kill-matrix-ammo-SMOKE')).toBe(false)
    expect(existsByTest(wrapper, 'kill-matrix-empty')).toBe(true)
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(false)
    expect(byTest(wrapper, 'kill-matrix-conditions-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(existsByTest(wrapper, 'kill-matrix-conditions-panel')).toBe(false)

    await selectAttacker(wrapper, 'v-pz4h')
    expect(store.killMatrix.attackerId).toBe('v-pz4h')
    expect(byTest(wrapper, 'kill-matrix-ammo-APCR').attributes('disabled')).toBeUndefined()
    expect(byTest(wrapper, 'kill-matrix-ammo-APDS').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'kill-matrix-ammo-HEAT').attributes('disabled')).toBeDefined()
    expect(existsByTest(wrapper, 'kill-matrix-empty')).toBe(true)

    await selectAttacker(wrapper, 'o-bazooka')
    expect(store.killMatrix.ammo).toBe('HEAT')
    expect(byTest(wrapper, 'kill-matrix-ammo-HEAT').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'kill-matrix-ammo-AP').attributes('disabled')).toBeDefined()

    await selectAttacker(wrapper, 'v-pz4h')
    expect(store.killMatrix.ammo).toBe('AP')
    await clickTest(wrapper, 'kill-matrix-ammo-APCR')
    expect(store.killMatrix.ammo).toBe('APCR')
    expect(byTest(wrapper, 'kill-matrix-ammo-APCR').attributes('aria-pressed')).toBe('true')

    await selectTarget(wrapper, 'v-t34')
    expect(store.killMatrix.targetId).toBe('v-t34')
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)

    await clickTest(wrapper, 'kill-matrix-range-increment')
    expect(store.killMatrix.range).toBe(1)
    await clickTest(wrapper, 'kill-matrix-range-decrement')
    expect(store.killMatrix.range).toBe(0)
    await setTestValue(wrapper, 'kill-matrix-range', '13')
    expect(store.killMatrix.range).toBe(13)
    await setTestValue(wrapper, 'kill-matrix-range', '-4')
    expect(store.killMatrix.range).toBe(0)
    expect(byTest(wrapper, 'kill-matrix-range').attributes('aria-label')).toBe('Range in hexes')
    expect(byTest(wrapper, 'kill-matrix-range-decrement').attributes('aria-label')).toBe(
      'Decrease range',
    )
    expect(byTest(wrapper, 'kill-matrix-range-increment').attributes('aria-label')).toBe(
      'Increase range',
    )

    await clickTest(wrapper, 'kill-matrix-conditions-toggle')
    expect(byTest(wrapper, 'kill-matrix-conditions-toggle').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(existsByTest(wrapper, 'kill-matrix-conditions-panel')).toBe(true)
    expect(byTest(wrapper, 'firing-status-normal').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(
      byTest(wrapper, 'condition-deliberate-immobilization-reason').text().toLowerCase(),
    ).toContain('to hit tab')

    await clickTest(wrapper, 'condition-buttoned-up')
    expect(store.killMatrix.conditions.buttonedUp).toBe(true)
    await clickTest(wrapper, 'conditions-stabilized')
    expect(store.killMatrix.stabilized).toBe(true)
    expect(byTest(wrapper, 'conditions-stabilized').attributes('aria-pressed')).toBe('true')
  })

  it('renders the tank diagram and accessible table with worked Pz IVH vs T-34 M43 values, bands, and legend', async () => {
    const { wrapper } = await setupWorkedExample()

    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)
    expect(existsByTest(wrapper, 'tank-kill-silhouette')).toBe(true)
    expect(byTest(wrapper, 'tank-kill-silhouette').find('svg').exists()).toBe(true)
    expect(existsByTest(wrapper, 'kill-matrix-zone-front')).toBe(true)
    expect(existsByTest(wrapper, 'kill-matrix-zone-side')).toBe(true)
    expect(existsByTest(wrapper, 'kill-matrix-zone-rear')).toBe(true)

    const frontHull = byTest(wrapper, 'kill-matrix-tile-front-hull')
    const frontTurret = byTest(wrapper, 'kill-matrix-tile-front-turret')
    const sideHull = byTest(wrapper, 'kill-matrix-tile-side-hull')
    const sideTurret = byTest(wrapper, 'kill-matrix-tile-side-turret')
    const rearHull = byTest(wrapper, 'kill-matrix-tile-rear-hull')
    const rearTurret = byTest(wrapper, 'kill-matrix-tile-rear-turret')

    expect(frontHull.text()).toContain('23.1%')
    expect(frontHull.text()).toContain('per shot')
    expect(frontHull.text()).toContain('27.8%')
    expect(frontHull.text().toLowerCase()).toContain('given hit')
    expect(frontHull.text()).toContain('TK# 6')
    expect(frontHull.attributes('data-available')).toBe('true')
    expect(frontHull.attributes('data-probability-band')).toBe('low')

    expect(sideHull.text()).toContain('76.4%')
    expect(sideHull.text()).toContain('91.7%')
    expect(sideHull.text()).toContain('TK# 11')
    expect(rearHull.text()).toContain('81%')
    expect(rearHull.text()).toContain('97.2%')
    expect(rearHull.text()).toContain('TK# 12')
    expect(frontTurret.text()).toContain('23.1%')
    expect(sideTurret.text()).toContain('76.4%')
    expect(rearTurret.text()).toContain('81%')

    const bands = frontHull.findAll('[data-test="kill-matrix-tile-band"]')
    const bandColors = bands.map((band) => band.attributes('data-band-color'))
    expect(bandColors).toContain('burning')
    expect(bandColors).toContain('eliminated')
    expect(bandColors).toContain('immobilize')
    expect(bandColors).toContain('shock')
    expect(bandColors).toContain('dud')
    expect(bands.some((band) => band.text().toLowerCase().includes('burning'))).toBe(true)
    expect(
      bands.some((band) => band.classes().some((name) => name.startsWith('kill-band-pattern-'))),
    ).toBe(true)

    const frontAny = byTest(wrapper, 'kill-matrix-any-front')
    expect(frontAny.exists()).toBe(true)
    expect(frontAny.text()).toContain('23.1%')
    expect(frontAny.text()).toContain('27.8%')
    expect(byTest(wrapper, 'kill-matrix-any-side').text()).toContain('76.4%')
    expect(byTest(wrapper, 'kill-matrix-any-rear').text()).toContain('97.2%')

    const frontHullLabel = frontHull.attributes('aria-label') ?? ''
    expect(frontHullLabel).toContain('PzKpfw IVH')
    expect(frontHullLabel).toContain('T-34 M43')
    expect(frontHullLabel.toLowerCase()).toContain('front hull')
    expect(frontHullLabel).toContain('23.1%')
    expect(frontHull.attributes('aria-pressed')).toBe('false')
    expect((frontAny.attributes('aria-label') ?? '').toLowerCase()).toContain('any aspect')

    expect(existsByTest(wrapper, 'kill-matrix-table')).toBe(true)
    const cells = [
      'front-hull',
      'front-turret',
      'side-hull',
      'side-turret',
      'rear-hull',
      'rear-turret',
    ]
    for (const key of cells) {
      expect(existsByTest(wrapper, `kill-matrix-cell-${key}`)).toBe(true)
    }
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').text()).toContain('23.1%')
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').text()).toContain('27.8%')
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').text()).toContain('TK# 6')
    expect(byTest(wrapper, 'kill-matrix-cell-side-hull').text()).toContain('76.4%')
    expect(byTest(wrapper, 'kill-matrix-cell-side-hull').text()).toContain('91.7%')
    expect(byTest(wrapper, 'kill-matrix-cell-rear-hull').text()).toContain('81%')
    expect(byTest(wrapper, 'kill-matrix-cell-rear-hull').text()).toContain('97.2%')
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').attributes('aria-label')).toContain(
      '23.1%',
    )
    expect(byTest(wrapper, 'kill-matrix-cell-side-turret').attributes('aria-label')).toContain(
      'Side turret',
    )

    const legend = byTest(wrapper, 'kill-matrix-legend')
    expect(legend.exists()).toBe(true)
    const legendText = legend.text()
    expect(legendText).toMatch(/per-shot/i)
    expect(legendText).toMatch(/given hit|conditional/i)
    expect(legendText).toMatch(/Dud/i)
    expect(legendText).toMatch(/Critical Hit/i)
    expect(legendText).toMatch(/direct fire/i)
    expect(legendText).toMatch(/special notes/i)
    expect(legendText).toMatch(/Hull Down/i)
    expect(legendText).toMatch(/To Hit conditions|Attack conditions/i)
    expect(legendText).toContain('Burning Wreck')
    expect(legendText).toContain('Eliminated')
    expect(legendText).toContain('Immobilize')
    expect(legendText).toContain('Shock')
    expect(legend.find('[data-test="kill-matrix-probability-legend"]').exists()).toBe(true)
    expect(legend.find('[data-test="kill-matrix-band-legend"]').exists()).toBe(true)
  })

  it('populates the details panel from diagram tiles, table cells, and any-aspect selection', async () => {
    const { wrapper, store } = await setupWorkedExample()

    expect(existsByTest(wrapper, 'kill-matrix-details-empty')).toBe(true)

    await clickTest(wrapper, 'kill-matrix-tile-front-hull')
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').attributes('aria-pressed')).toBe('true')
    const details = byTest(wrapper, 'kill-matrix-details')
    expect(details.exists()).toBe(true)
    expect(details.text().toLowerCase()).toContain('front hull')
    expect(byTest(wrapper, 'details-per-shot').text()).toBe('23.1%')
    expect(byTest(wrapper, 'details-conditional').text()).toBe('27.8%')
    expect(byTest(wrapper, 'details-hit-probability').text()).toBe('83.3%')
    expect(byTest(wrapper, 'details-basic-th').text()).toBe('8')
    expect(byTest(wrapper, 'details-modified-th').text()).toBe('9')
    expect(byTest(wrapper, 'details-final-th').text()).toBe('9')
    expect(byTest(wrapper, 'details-basic-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-modified-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-final-tk').text()).toBe('6')
    expect(byTest(wrapper, 'details-case-a').text()).toBe('0')
    expect(byTest(wrapper, 'details-case-d').text()).toBe('0')
    expect(byTest(wrapper, 'details-af').text()).toBe('11')

    const thresholds = details.findAll('[data-test="details-threshold"]')
    expect(thresholds.map((row) => row.attributes('data-threshold'))).toEqual(
      expect.arrayContaining([
        'dud',
        'eliminated',
        'burning-wreck',
        'immobilize',
        'possible-shock',
        'no-effect',
      ]),
    )
    expect(details.text()).toContain('Dud')
    expect(details.text()).toContain('12')
    expect(details.text()).toContain('Burning Wreck')
    expect(details.text()).toContain('Immobilize')
    expect(details.text()).toContain('Automatic Shock')

    const thRows = details.findAll('[data-test="details-th-row"]')
    expect(thRows.length).toBeGreaterThanOrEqual(2)
    expect(thRows.some((row) => row.attributes('data-source') === 'C4')).toBe(true)
    expect(thRows.some((row) => row.attributes('data-source') === 'C3')).toBe(true)
    expect(details.text()).toContain('C4')

    await clickTest(wrapper, 'kill-matrix-cell-side-turret')
    expect(byTest(wrapper, 'kill-matrix-cell-side-turret').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(details.text().toLowerCase()).toContain('side turret')
    expect(byTest(wrapper, 'details-per-shot').text()).toBe('76.4%')
    expect(byTest(wrapper, 'details-conditional').text()).toBe('91.7%')
    expect(byTest(wrapper, 'details-final-tk').text()).toBe('11')
    expect(byTest(wrapper, 'details-af').text()).toBe('6')
    expect(byTest(wrapper, 'details-case-a').text()).toBe('0')

    await clickTest(wrapper, 'kill-matrix-tile-rear-hull')
    expect(byTest(wrapper, 'kill-matrix-tile-rear-hull').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'details-modified-tk').text()).toBe('18')
    expect(byTest(wrapper, 'details-final-tk').text()).toBe('12')
    expect(byTest(wrapper, 'details-case-a').text()).toBe('+1')
    expect(byTest(wrapper, 'details-case-d').text()).toBe('0')
    expect(byTest(wrapper, 'details-af').text()).toBe('6')

    await clickTest(wrapper, 'kill-matrix-any-side')
    expect(byTest(wrapper, 'kill-matrix-any-side').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'details-any').exists()).toBe(true)
    expect(byTest(wrapper, 'details-any').text()).toContain('Any aspect')
    expect(byTest(wrapper, 'details-any').text()).toContain('76.4%')
    expect(byTest(wrapper, 'details-any').text()).toContain('91.7%')
    expect(store.killMatrix.attackerId).toBe('v-pz4h')
    expect(store.killMatrix.targetId).toBe('v-t34')
    expect(store.killMatrix.range).toBe(13)
  })

  it('handles Hull Down by making hull cells unavailable and using turret-only any-aspect results', async () => {
    const { wrapper, store } = await setupWorkedExample()

    await clickTest(wrapper, 'kill-matrix-conditions-toggle')
    await clickTest(wrapper, 'condition-hull-down')
    expect(store.killMatrix.conditions.hullDown).toBe(true)

    for (const facing of ['front', 'side', 'rear']) {
      const hull = byTest(wrapper, `kill-matrix-tile-${facing}-hull`)
      const turret = byTest(wrapper, `kill-matrix-tile-${facing}-turret`)
      expect(hull.attributes('data-available')).toBe('false')
      expect(hull.text()).toContain('Unavailable')
      expect(hull.text()).toMatch(/Hull Down/i)
      expect(turret.attributes('data-available')).toBe('true')
    }
    expect(byTest(wrapper, 'kill-matrix-tile-front-turret').text()).toContain('27.8%')
    expect(byTest(wrapper, 'kill-matrix-tile-front-turret').text()).toContain('10%')
    expect(byTest(wrapper, 'kill-matrix-any-front').text()).toContain('27.8%')
    expect(byTest(wrapper, 'kill-matrix-any-front').text()).toContain('10%')
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').text()).toContain('Unavailable')

    await clickTest(wrapper, 'kill-matrix-tile-front-hull')
    const details = byTest(wrapper, 'kill-matrix-details')
    expect(details.text()).toMatch(/Hull Down/i)
    expect(details.text()).toContain('Unavailable')

    await clickTest(wrapper, 'kill-matrix-any-front')
    const anyDetails = byTest(wrapper, 'details-any')
    expect(anyDetails.text()).toContain('Any aspect')
    expect(anyDetails.text()).toContain('27.8%')
    expect(anyDetails.text()).toContain('10%')
    expect(anyDetails.text()).toContain('13')
    expect(anyDetails.text()).toContain('36.1%')
  })

  it('shows clear unsupported, empty, and warning states without fake matrix numbers', async () => {
    const empty = await setupTab()
    expect(existsByTest(empty.wrapper, 'kill-matrix-empty')).toBe(true)
    expect(existsByTest(empty.wrapper, 'tank-kill-diagram')).toBe(false)
    await selectAttacker(empty.wrapper, 'v-pz4h')
    expect(existsByTest(empty.wrapper, 'kill-matrix-empty')).toBe(true)
    expect(byTest(empty.wrapper, 'kill-matrix-empty').text().toLowerCase()).toContain(
      'target',
    )
    await selectTarget(empty.wrapper, 'v-t34')
    expect(existsByTest(empty.wrapper, 'tank-kill-diagram')).toBe(true)

    const missingTable = await setupTab({ includeTable: false })
    expect(existsByTest(missingTable.wrapper, 'kill-matrix-table-unavailable')).toBe(true)
    expect(existsByTest(missingTable.wrapper, 'tank-kill-diagram')).toBe(false)
    expect(
      byTest(missingTable.wrapper, 'kill-matrix-table-unavailable').text().toLowerCase(),
    ).toContain('to hit table')
    await selectAttacker(missingTable.wrapper, 'v-pz4h')
    await selectTarget(missingTable.wrapper, 'v-t34')
    expect(existsByTest(missingTable.wrapper, 'kill-matrix-table-unavailable')).toBe(true)
    expect(existsByTest(missingTable.wrapper, 'tank-kill-diagram')).toBe(false)

    const badArmor = await setupTab()
    await selectAttacker(badArmor.wrapper, 'v-pz4h')
    await selectTarget(badArmor.wrapper, 'v-bad-armor')
    await setTestValue(badArmor.wrapper, 'kill-matrix-range', '13')
    expect(existsByTest(badArmor.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(badArmor.wrapper, 'kill-matrix-reason').text()).toMatch(/armor|T code/i)
    expect(existsByTest(badArmor.wrapper, 'tank-kill-diagram')).toBe(false)

    await selectTarget(badArmor.wrapper, 'v-empty-armor')
    expect(existsByTest(badArmor.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(badArmor.wrapper, 'kill-matrix-reason').text()).toMatch(/armor factor/i)

    const nonVehicle = await setupTab()
    nonVehicle.store.killMatrix.attackerId = 'v-pz4h'
    nonVehicle.store.killMatrix.targetId = 'o-at'
    nonVehicle.store.killMatrix.range = 13
    await nextTick()
    expect(existsByTest(nonVehicle.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(nonVehicle.wrapper, 'kill-matrix-reason').text()).toMatch(/vehicle/i)
    expect(existsByTest(nonVehicle.wrapper, 'tank-kill-diagram')).toBe(false)

    const unusable = await setupTab()
    unusable.store.killMatrix.attackerId = 'v-unusable'
    unusable.store.killMatrix.targetId = 'v-t34'
    unusable.store.killMatrix.range = 13
    await nextTick()
    expect(existsByTest(unusable.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(unusable.wrapper, 'kill-matrix-reason').text()).toMatch(/machine gun/i)

    const badAmmo = await setupTab()
    badAmmo.store.killMatrix.attackerId = 'v-pz4h'
    badAmmo.store.killMatrix.targetId = 'v-t34'
    badAmmo.store.killMatrix.range = 13
    badAmmo.store.killMatrix.ammo = 'HE'
    await nextTick()
    expect(existsByTest(badAmmo.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(badAmmo.wrapper, 'kill-matrix-reason').text()).toMatch(/HE|out of scope/i)

    const unavailableAmmo = await setupTab()
    unavailableAmmo.store.killMatrix.attackerId = 'v-pz4h'
    unavailableAmmo.store.killMatrix.targetId = 'v-t34'
    unavailableAmmo.store.killMatrix.range = 13
    unavailableAmmo.store.killMatrix.ammo = 'HEAT'
    await nextTick()
    expect(existsByTest(unavailableAmmo.wrapper, 'kill-matrix-unavailable')).toBe(true)
    expect(byTest(unavailableAmmo.wrapper, 'kill-matrix-reason').text()).toMatch(
      /HEAT ammunition/i,
    )

    const longRange = await setupTab()
    await selectAttacker(longRange.wrapper, 'v-pz4h')
    await selectTarget(longRange.wrapper, 'v-t34')
    await setTestValue(longRange.wrapper, 'kill-matrix-range', '79')
    expect(existsByTest(longRange.wrapper, 'tank-kill-diagram')).toBe(true)
    expect(byTest(longRange.wrapper, 'kill-matrix-tile-front-hull').attributes('data-available')).toBe(
      'false',
    )
    expect(byTest(longRange.wrapper, 'kill-matrix-tile-front-hull').text()).toMatch(/NA/i)
    expect(byTest(longRange.wrapper, 'kill-matrix-any-front').text()).toContain('Unavailable')
    expect(byTest(longRange.wrapper, 'kill-matrix-cell-front-hull').text()).toContain(
      'Unavailable',
    )
  })

  it('uses container-query hooks, fixed selectors with a scrollable body, touch-sized controls, and accessible labels', async () => {
    const { wrapper } = await setupWorkedExample()

    const root = tab(wrapper)
    expect(root.classes()).toContain('@container/tank-kill-matrix')
    expect(root.classes()).toEqual(expect.arrayContaining(['flex', 'min-h-0', 'flex-1', 'flex-col', 'overflow-hidden']))
    expect(byTest(wrapper, 'kill-matrix-selectors').classes()).toContain('shrink-0')
    expect(byTest(wrapper, 'kill-matrix-body').classes()).toEqual(
      expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']),
    )
    const layoutClasses = byTest(wrapper, 'kill-matrix-layout').classes()
    expect(layoutClasses.some((name) => name.includes('/tank-kill-matrix:'))).toBe(true)
    const diagramClasses = byTest(wrapper, 'tank-kill-diagram').classes()
    expect(diagramClasses.some((name) => name.includes('/tank-kill-matrix:'))).toBe(true)
    expect(
      byTest(wrapper, 'kill-matrix-zone-front')
        .classes()
        .some((name) => name.includes('/tank-kill-matrix:')),
    ).toBe(true)
    expect(
      byTest(wrapper, 'kill-matrix-details')
        .classes()
        .some((name) => name.includes('/tank-kill-matrix:')),
    ).toBe(true)

    for (const element of root.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }

    expect(byTest(wrapper, 'kill-matrix-attacker-select').classes()).toEqual(
      expect.arrayContaining(['h-8']),
    )
    expect(byTest(wrapper, 'kill-matrix-target-select').classes()).toEqual(
      expect.arrayContaining(['h-8']),
    )
    expect(byTest(wrapper, 'kill-matrix-ammo-AP').classes()).toEqual(
      expect.arrayContaining(['min-h-8']),
    )
    expect(byTest(wrapper, 'kill-matrix-conditions-toggle').classes()).toEqual(
      expect.arrayContaining(['min-h-8']),
    )
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').classes()).toEqual(
      expect.arrayContaining(['min-h-8']),
    )
    expect(byTest(wrapper, 'kill-matrix-range').classes()).toContain('h-8')
    expect(byTest(wrapper, 'kill-matrix-attacker-select').attributes('aria-label')).toBe(
      'Attacker',
    )
    expect(byTest(wrapper, 'kill-matrix-target-select').attributes('aria-label')).toBe(
      'Target vehicle',
    )
    expect(byTest(wrapper, 'kill-matrix-range').attributes('aria-label')).toBe('Range in hexes')
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').element.tagName).toBe('BUTTON')
    expect(byTest(wrapper, 'kill-matrix-cell-front-hull').element.tagName).toBe('BUTTON')
  })

  it('persists kill matrix selections and conditions in the session store across close and reopen', async () => {
    const { wrapper, open, store } = await setupWorkedExample()

    await clickTest(wrapper, 'kill-matrix-ammo-APCR')
    await clickTest(wrapper, 'kill-matrix-conditions-toggle')
    await clickTest(wrapper, 'condition-buttoned-up')
    await clickTest(wrapper, 'condition-concealed')
    await clickTest(wrapper, 'conditions-stabilized')

    expect(store.killMatrix).toMatchObject({
      attackerId: 'v-pz4h',
      targetId: 'v-t34',
      range: 13,
      ammo: 'APCR',
      stabilized: true,
    })
    expect(store.killMatrix.conditions.buttonedUp).toBe(true)
    expect(store.killMatrix.conditions.concealed).toBe(true)

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()

    expect(byTest(wrapper, 'kill-matrix-attacker-select').element).toHaveProperty(
      'value',
      'v-pz4h',
    )
    expect(byTest(wrapper, 'kill-matrix-target-select').element).toHaveProperty(
      'value',
      'v-t34',
    )
    expect(byTest(wrapper, 'kill-matrix-range').element).toHaveProperty('value', '13')
    expect(byTest(wrapper, 'kill-matrix-ammo-APCR').attributes('aria-pressed')).toBe('true')
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)
    expect(byTest(wrapper, 'kill-matrix-conditions-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    await clickTest(wrapper, 'kill-matrix-conditions-toggle')
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'condition-concealed').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'conditions-stabilized').attributes('aria-pressed')).toBe('true')
  })
})
