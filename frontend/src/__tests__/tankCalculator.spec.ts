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
    'v-pz4h',
    {
      nation: 'german',
      name: 'PzKpfw IVH',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      armor: makeArmor(
        { frontHull: 8, frontTurret: 6, sideHull: 3, sideTurret: 4, rearHull: 3, rearTurret: 4 },
        { rawAf: '8/3', rawTa: '-F/+SR' },
      ),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [makeAmmoEntry('APCR')],
    },
    'PzKpfw IVH',
  ),
  vehicle(
    'v-t34',
    {
      nation: 'russian',
      name: 'T-34 M43',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 11,
        frontTurret: 11,
        sideHull: 6,
        sideTurret: 6,
        rearHull: 6,
        rearTurret: 6,
      }),
      weapon: makeWeapon({
        display: '76L',
        caliber_mm: 76,
        barrel: 'long',
        gun_type: 'st',
        requires_bu: true,
      }),
      ammo: [makeAmmoEntry('APCR')],
    },
    'T-34 M43',
  ),
  vehicle(
    'v-panther',
    {
      nation: 'german',
      name: 'Panther',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(1),
      armor: makeArmor({
        frontHull: 8,
        frontTurret: 11,
        sideHull: 4,
        sideTurret: 6,
        rearHull: 4,
        rearTurret: 6,
      }),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
      ammo: [makeAmmoEntry('APCR')],
    },
    'Panther',
  ),
  vehicle(
    'v-big',
    {
      nation: 'german',
      name: 'Big Target',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(3),
      armor: makeArmor({
        frontHull: 6,
        frontTurret: 6,
        sideHull: 3,
        sideTurret: 3,
        rearHull: 3,
        rearTurret: 3,
      }),
      weapon: makeWeapon({ display: '75L', caliber_mm: 75, barrel: 'long', gun_type: 't' }),
    },
    'Big Target',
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
      ammo: [makeAmmoEntry('APCR', {})],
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
    'v-armor-exception',
    {
      nation: 'russian',
      name: 'Special Armor Target',
      dates: dateRange(1943, 1945),
      target_size: makeTargetSize(0),
      armor: makeArmor({
        frontHull: 11,
        frontTurret: 11,
        sideHull: 6,
        sideTurret: 6,
        rearHull: 6,
        rearTurret: 6,
      }),
      weapon: makeWeapon({ display: '76L', caliber_mm: 76, barrel: 'long', gun_type: 'st' }),
      ammo: [makeAmmoEntry('APCR')],
      exceptions: [
        {
          subjects: ['armor'],
          text: 'A TK DR on a turret hit is resolved as if against an unarmored target.',
        },
      ],
    },
    'Special Armor Target',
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
  ordnance(
    'o-bazooka',
    {
      nation: 'us',
      name: 'Bazooka',
      ammo: [makeAmmoEntry('HEAT', {}), makeAmmoEntry('SMOKE', {})],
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
        gun_type: 'nt',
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

async function setupCalculator() {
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
  store.setActiveView('calculator')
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

function calc(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[data-test="tank-calculator"]')
}

function byTest(wrapper: ReturnType<typeof mount>, test: string) {
  return calc(wrapper).find(`[data-test="${test}"]`)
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

async function selectPicker(
  wrapper: ReturnType<typeof mount>,
  testId: string,
  unitId: string | null,
) {
  const picker = byTest(wrapper, testId)
  const input = picker.find(`[data-test="${testId}-input"]`)
  await input.trigger('focus')
  await nextTick()
  const option =
    unitId === null
      ? picker.find('[role="option"][data-null-option="true"]')
      : picker.find(`[role="option"][data-unit-id="${unitId}"]`)
  expect(option.exists()).toBe(true)
  await option.trigger('click')
  await nextTick()
}

async function selectAttacker(wrapper: ReturnType<typeof mount>, id: string | null) {
  await selectPicker(wrapper, 'tank-calculator-attacker-picker', id)
}

async function selectTarget(wrapper: ReturnType<typeof mount>, id: string | null) {
  await selectPicker(wrapper, 'tank-calculator-target-picker', id)
}

async function setupWorkedExample() {
  const setup = await setupCalculator()
  await selectAttacker(setup.wrapper, 'v-pz4h')
  await selectTarget(setup.wrapper, 'v-t34')
  await setTestValue(setup.wrapper, 'tank-calculator-range', '13')
  return setup
}

describe('Tank Tool unified Calculator', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults to pure To Kill mode with picker eligibility and no To Hit controls', async () => {
    const { wrapper, store } = await setupCalculator()

    expect(calc(wrapper).exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator-toggle"]').classes()).toContain('ml-auto')
    expect(store.calculator.includeToHit).toBe(false)
    expect(byTest(wrapper, 'tank-calculator-include-to-hit').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(false)
    expect(existsByTest(wrapper, 'tank-calculator-profile-section')).toBe(false)
    expect(existsByTest(wrapper, 'tank-attack-conditions')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)
    expect(byTest(wrapper, 'condition-hull-down').attributes('aria-pressed')).toBe('false')
    expect(store.calculator.range).toBe(6)
    expect(byTest(wrapper, 'tank-calculator-range').element).toHaveProperty('value', '6')
    expect(byTest(wrapper, 'tank-calculator-core').findAll('h3')).toHaveLength(0)
    expect(byTest(wrapper, 'tank-calculator-core').find('[role="group"][aria-label="Ammo"]').exists()).toBe(true)
    expect(
      byTest(wrapper, 'tank-calculator-core')
        .findAll('span')
        .some((span) => span.text().trim() === 'Ammo'),
    ).toBe(false)
    expect(existsByTest(wrapper, 'tank-calculator-empty')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-empty').text()).toContain('attacker')
    expect(byTest(wrapper, 'tank-calculator-empty').text()).toContain('target vehicle')

    const attackerPicker = byTest(wrapper, 'tank-calculator-attacker-picker')
    const targetPicker = byTest(wrapper, 'tank-calculator-target-picker')
    await attackerPicker.find('[data-test="tank-calculator-attacker-picker-input"]').trigger('focus')
    await nextTick()
    const attackerNames = attackerPicker
      .findAll('[role="option"] [data-test="tank-calculator-attacker-picker-option-name"]')
      .map((name) => name.text())
    expect(attackerNames.join(' ')).toContain('PzKpfw IVH')
    expect(attackerNames.join(' ')).toContain('Bazooka')
    expect(attackerNames.join(' ')).toContain('T-34 M43')
    expect(attackerNames.join(' ')).not.toContain('Halftrack')
    expect(attackerNames.join(' ')).not.toContain('5cm leGrW 36')
    expect(attackerNames.join(' ')).not.toContain('Panzerfaust')
    expect(attackerPicker.find('[role="option"][data-null-option="true"]').exists()).toBe(false)

    await targetPicker.find('[data-test="tank-calculator-target-picker-input"]').trigger('focus')
    await nextTick()
    const targetNames = targetPicker
      .findAll('[role="option"] [data-test="tank-calculator-target-picker-option-name"]')
      .map((name) => name.text())
    expect(targetNames.join(' ')).toContain('T-34 M43')
    expect(targetNames.join(' ')).toContain('PzKpfw IVH')
    expect(targetNames.join(' ')).not.toContain('Bazooka')
    expect(targetNames.join(' ')).not.toContain('Panzerfaust')
    expect(targetPicker.find('[role="option"][data-null-option="true"]').exists()).toBe(false)
  })

  it('renders pure To Kill facing cards without Any aspect or result chips, trimmed details, and collapsed legend at the bottom', async () => {
    const { wrapper } = await setupWorkedExample()

    expect(existsByTest(wrapper, 'tank-calculator-empty')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)

    const zones = byTest(wrapper, 'tank-kill-diagram').findAll(
      '[data-test^="kill-matrix-zone-"]',
    )
    expect(zones.map((zone) => zone.attributes('data-facing'))).toEqual([
      'front',
      'side',
      'rear',
    ])
    for (const zone of zones) {
      expect(zone.attributes('role')).toBe('group')
      expect(zone.findAll('button')).toHaveLength(2)
    }

    const frontHull = byTest(wrapper, 'kill-matrix-tile-front-hull')
    const frontTurret = byTest(wrapper, 'kill-matrix-tile-front-turret')
    const sideHull = byTest(wrapper, 'kill-matrix-tile-side-hull')
    const rearHull = byTest(wrapper, 'kill-matrix-tile-rear-hull')

    expect(frontHull.text().toLowerCase()).toContain('hull')
    expect(frontHull.text()).toContain('27.8%')
    expect(frontHull.text()).toContain('TK# 6 (27.8%)')
    expect(frontHull.text().toLowerCase()).not.toContain('per shot')
    expect(frontHull.text().toLowerCase()).not.toContain('given hit')
    expect(frontHull.attributes('data-available')).toBe('true')
    expect(frontHull.attributes('data-probability-band')).toBe('low')
    expect(frontHull.find('[data-test="kill-matrix-tile-headline"]').text()).toBe('27.8%')
    expect(frontHull.find('[data-test="kill-matrix-tile-tk-line"]').text()).toBe(
      'TK# 6 (27.8%)',
    )
    expect(frontHull.find('[data-test="kill-matrix-tile-final-tk"]').exists()).toBe(false)
    expect(frontHull.find('[data-test="kill-matrix-tile-per-shot"]').exists()).toBe(false)
    expect(frontHull.find('[data-test="kill-matrix-tile-conditional"]').exists()).toBe(false)

    expect(sideHull.text()).toContain('91.7%')
    expect(sideHull.text()).toContain('TK# 11 (91.7%)')
    expect(rearHull.text()).toContain('97.2%')
    expect(rearHull.text()).toContain('TK# 12 (97.2%)')
    expect(frontTurret.text()).toContain('27.8%')

    expect(calc(wrapper).findAll('[data-test="kill-matrix-tile-band"]')).toHaveLength(0)
    expect(calc(wrapper).findAll('[data-test="kill-matrix-any-front"]')).toHaveLength(0)
    expect(calc(wrapper).findAll('[data-test="kill-matrix-any-side"]')).toHaveLength(0)
    expect(calc(wrapper).findAll('[data-test="kill-matrix-any-rear"]')).toHaveLength(0)
    expect(calc(wrapper).findAll('[data-aspect="any"]')).toHaveLength(0)
    expect(calc(wrapper).text()).not.toContain('Any aspect')

    const frontHullLabel = frontHull.attributes('aria-label') ?? ''
    expect(frontHullLabel).toContain('PzKpfw IVH')
    expect(frontHullLabel).toContain('T-34 M43')
    expect(frontHullLabel.toLowerCase()).toContain('front hull')
    expect(frontHullLabel).toContain('27.8%')
    expect(frontHullLabel.toLowerCase()).toContain('given hit')
    expect(
      calc(wrapper)
        .findAll('button')
        .filter((button) =>
          (button.attributes('aria-label') ?? '').toLowerCase().includes('any aspect'),
        ),
    ).toHaveLength(0)

    expect(existsByTest(wrapper, 'tank-to-hit-ammo-note')).toBe(false)
    expect(existsByTest(wrapper, 'kill-matrix-ammo-note')).toBe(false)
    expect(calc(wrapper).text()).not.toContain('Some ammunition is not listed')

    const result = byTest(wrapper, 'kill-matrix-result')
    const details = byTest(wrapper, 'kill-matrix-details')
    const legend = byTest(wrapper, 'kill-matrix-legend')
    const resultChildren = Array.from(result.element.children)
    expect(resultChildren.indexOf(details.element)).toBeGreaterThanOrEqual(0)
    expect(resultChildren.indexOf(legend.element)).toBe(resultChildren.length - 1)
    expect(legend.element.tagName).toBe('DETAILS')
    expect(legend.attributes('open')).toBeUndefined()
    const legendToggle = legend.find('[data-test="kill-matrix-legend-toggle"]')
    expect(legendToggle.text()).toContain('Legend & assumptions')
    expect(legendToggle.text()).toContain('Show')
    expect(legendToggle.text()).not.toContain('Hide')
    expect(legend.text()).toContain('Burning Wreck')
    expect(legend.text()).toContain('Eliminated')
    expect(legend.text()).toMatch(/Dud/i)
    expect(legend.text()).toMatch(/Critical Hit/i)
    expect(legend.text()).toMatch(/Direct fire/i)
    expect(legend.text()).toMatch(/TH conditions/i)
    expect(legend.text()).toMatch(/Hull Down/i)
    expect(legend.text()).not.toContain('Any aspect')
    expect(legend.text()).not.toContain('neutral')
    expect(legend.find('[data-test="kill-matrix-probability-legend"]').exists()).toBe(true)
    expect(legend.find('[data-test="kill-matrix-band-legend"]').exists()).toBe(false)

    const legendElement = legend.element as HTMLDetailsElement
    legendElement.open = true
    await legend.trigger('toggle')
    expect(legendToggle.text()).toContain('Hide')
    expect(legendToggle.text()).not.toContain('Show')
    legendElement.open = false
    await legend.trigger('toggle')
    expect(legendToggle.text()).toContain('Show')

    expect(existsByTest(wrapper, 'kill-matrix-details-empty')).toBe(true)

    await clickTest(wrapper, 'kill-matrix-tile-front-hull')
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').attributes('aria-pressed')).toBe('true')
    expect(details.text().toLowerCase()).toContain('front hull')
    expect(details.text()).not.toContain('PzKpfw IVH')
    expect(details.text()).not.toContain('T-34 M43')
    expect(details.text()).not.toContain('Per shot')
    expect(details.text()).not.toContain('Given hit')
    expect(details.text()).not.toContain('Hit probability')
    expect(existsByTest(wrapper, 'details-per-shot')).toBe(false)
    expect(existsByTest(wrapper, 'details-conditional')).toBe(false)
    expect(existsByTest(wrapper, 'details-hit-probability')).toBe(false)
    expect(existsByTest(wrapper, 'details-final-tk')).toBe(false)
    expect(existsByTest(wrapper, 'details-to-hit')).toBe(false)
    expect(existsByTest(wrapper, 'details-basic-th')).toBe(false)
    expect(existsByTest(wrapper, 'details-modified-th')).toBe(false)
    expect(existsByTest(wrapper, 'details-final-th')).toBe(false)
    expect(byTest(wrapper, 'details-basic-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-modified-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-tk-final').text()).toBe('6')
    expect(byTest(wrapper, 'details-case-a').text()).toBe('0')
    expect(byTest(wrapper, 'details-case-d').text()).toBe('0')
    expect(byTest(wrapper, 'details-af').text()).toBe('11')
    expect(details.findAll('[data-test="details-th-row"]')).toHaveLength(0)

    const detailSections = details
      .findAll('section')
      .map((section) => section.attributes('data-test'))
    expect(detailSections.indexOf('details-thresholds')).toBeGreaterThanOrEqual(0)
    expect(detailSections.indexOf('details-thresholds')).toBeLessThan(
      detailSections.indexOf('details-tk'),
    )

    const rows = details.findAll('[data-test="details-threshold"]')
    expect(rows.map((row) => row.attributes('data-threshold'))).toEqual([
      'burning-wreck',
      'eliminated-not-burning',
      'immobilize',
      'possible-shock',
      'dud',
      'no-effect',
    ])
    expect(rows.map((row) => row.attributes('data-band-color'))).toEqual([
      'burning',
      'eliminated',
      'immobilize',
      'shock',
      'dud',
      'none',
    ])
    expect(rows[0]?.classes()).toEqual(
      expect.arrayContaining([
        'border-red-600/60',
        'bg-red-500/20',
        'kill-band-pattern-burning',
      ]),
    )
    expect(rows[1]?.classes()).toEqual(
      expect.arrayContaining([
        'border-orange-600/60',
        'bg-orange-500/20',
        'kill-band-pattern-eliminated',
      ]),
    )
    const rowLabels = ['Burning Wreck', 'Eliminated', 'Immobilize (hull)', 'Possible Shock', 'Dud', 'No effect']
    for (const [index, label] of rowLabels.entries()) {
      expect(rows[index]?.text()).toContain(label)
    }
    expect(rows[1]?.text()).not.toContain('not burning')
    expect(details.text()).not.toContain('Eliminated (not burning)')
    expect(details.text()).not.toContain('Included in Eliminated')
    expect(details.text()).not.toContain('Not applicable')
    expect(details.text()).not.toContain('No DR values')
    expect(rows[0]?.text()).toContain('DR 2–3')
    expect(rows[0]?.text()).toContain('8.3%')
    expect(rows[1]?.text()).toContain('19.4%')
    expect(rows[2]?.text()).toContain('13.9%')
    expect(rows[3]?.text()).toContain('16.7%')
    expect(rows[4]?.text()).toContain('2.8%')
    expect(rows[5]?.text()).toContain('38.9%')
    const sum = rows
      .map((row) => Number((row.text().match(/(\d+\.\d+)%/) ?? ['', '0'])[1]))
      .reduce((total, value) => total + value, 0)
    expect(sum).toBeCloseTo(100, 5)
  })

  it('keeps applicable 0% threshold rows without No DR values and swaps the shock row for turret hits', async () => {
    const { wrapper } = await setupWorkedExample()

    await clickTest(wrapper, 'kill-matrix-tile-side-hull')
    const details = byTest(wrapper, 'kill-matrix-details')
    const sideRows = details.findAll('[data-test="details-threshold"]')
    expect(sideRows.map((row) => row.attributes('data-threshold'))).toEqual([
      'burning-wreck',
      'eliminated-not-burning',
      'immobilize',
      'possible-shock',
      'dud',
      'no-effect',
    ])
    const possibleShock = sideRows.find(
      (row) => row.attributes('data-threshold') === 'possible-shock',
    )
    expect(possibleShock?.text()).toContain('Possible Shock (NTC)')
    expect(possibleShock?.text()).toContain('0%')
    expect(possibleShock?.text()).not.toContain('DR')
    expect(possibleShock?.text()).not.toContain('No DR values')
    const noEffect = sideRows.find((row) => row.attributes('data-threshold') === 'no-effect')
    expect(noEffect?.text()).toContain('0%')
    expect(noEffect?.text()).not.toContain('DR')
    expect(details.text()).not.toContain('No DR values')
    expect(details.text()).not.toContain('Not applicable')

    await clickTest(wrapper, 'kill-matrix-tile-front-turret')
    const turretRows = details.findAll('[data-test="details-threshold"]')
    expect(turretRows.map((row) => row.attributes('data-threshold'))).toEqual([
      'burning-wreck',
      'eliminated-not-burning',
      'automatic-shock',
      'possible-shock',
      'dud',
      'no-effect',
    ])
    expect(turretRows[2]?.text()).toContain('Automatic Shock (turret)')
    expect(turretRows.map((row) => row.attributes('data-threshold'))).not.toContain(
      'immobilize',
    )
  })

  it('keeps Hull Down available in pure To Kill mode and makes hull cells unavailable', async () => {
    const { wrapper, store } = await setupWorkedExample()

    await clickTest(wrapper, 'condition-hull-down')
    expect(store.calculator.conditions.hullDown).toBe(true)
    expect(byTest(wrapper, 'condition-hull-down').attributes('aria-pressed')).toBe('true')

    for (const facing of ['front', 'side', 'rear']) {
      const hull = byTest(wrapper, `kill-matrix-tile-${facing}-hull`)
      const turret = byTest(wrapper, `kill-matrix-tile-${facing}-turret`)
      expect(hull.attributes('data-available')).toBe('false')
      expect(hull.text()).toContain('Unavailable')
      expect(hull.text()).toMatch(/Hull Down/i)
      expect(turret.attributes('data-available')).toBe('true')
    }
    expect(byTest(wrapper, 'kill-matrix-tile-front-turret').text()).toContain('27.8%')
    expect(calc(wrapper).findAll('[data-aspect="any"]')).toHaveLength(0)
    expect(calc(wrapper).text()).not.toContain('Any aspect')
  })

  it('reveals Weapon profile, Attack conditions, To Hit output, and combined per-shot cards when Include To Hit is on', async () => {
    const { wrapper, store } = await setupWorkedExample()

    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    expect(store.calculator.includeToHit).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-include-to-hit').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(existsByTest(wrapper, 'tank-calculator-profile-section')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(false)
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(byTest(wrapper, 'tank-calculator-profile-summary').text()).toBe(
      '75L · T/Gun · Black TH',
    )
    expect(existsByTest(wrapper, 'tank-attack-conditions')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    const resultCard = byTest(wrapper, 'tank-to-hit-result')
    expect(calc(wrapper).text()).not.toContain('Final To Hit')
    expect(calc(wrapper).text()).not.toContain('Final TH#')
    expect(resultCard.text()).not.toContain('Total DRM')
    expect(resultCard.text()).not.toContain('Calculation breakdown')
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 0 ≤ 9 TH')
    expect(byTest(wrapper, 'result-probability').text()).toBe('83.3%')
    expect(existsByTest(wrapper, 'result-drm-total')).toBe(false)
    expect(existsByTest(wrapper, 'result-final-th')).toBe(false)
    expect(existsByTest(wrapper, 'tank-calculator-summary')).toBe(false)

    const thInfo = byTest(wrapper, 'result-th-info')
    expect(thInfo.text()).toContain('Basic TH#')
    expect(thInfo.text()).toContain('Gun/ammo mod.')
    expect(thInfo.text()).toContain('Modified TH#')
    expect(thInfo.text()).toContain('TH colour')
    expect(thInfo.text()).toContain('Ammo')
    expect(thInfo.text()).toContain('Range')
    expect(byTest(wrapper, 'result-basic-th').text()).toBe('8')
    expect(byTest(wrapper, 'result-c4-total').text()).toBe('+1')
    expect(byTest(wrapper, 'result-modified-th').text()).toBe('9')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toBe('black')
    expect(byTest(wrapper, 'result-ammo').text()).toBe('AP (Ammo)')
    expect(byTest(wrapper, 'result-range').text()).toBe('13–18')

    const breakdownToggle = byTest(wrapper, 'tank-to-hit-breakdown-toggle')
    expect(breakdownToggle.attributes('aria-label')).toBe('Calculation breakdown')
    expect(breakdownToggle.attributes('aria-expanded')).toBe('false')
    expect(breakdownToggle.attributes('aria-controls')).toBe('tank-to-hit-breakdown-panel')
    const formulaBox = breakdownToggle.element.parentElement
    expect(formulaBox?.querySelector('[data-test="result-formula"]')).not.toBeNull()
    expect(existsByTest(wrapper, 'tank-to-hit-breakdown')).toBe(false)

    const frontHull = byTest(wrapper, 'kill-matrix-tile-front-hull')
    expect(frontHull.find('[data-test="kill-matrix-tile-headline"]').text()).toBe('23.1%')
    expect(frontHull.find('[data-test="kill-matrix-tile-tk-line"]').text()).toBe(
      'TK# 6 (27.8%)',
    )
    expect(frontHull.text().toLowerCase()).not.toContain('per shot')
    expect(frontHull.text().toLowerCase()).not.toContain('given hit')
    expect(frontHull.attributes('data-probability-band')).toBe('low')

    expect(calc(wrapper).findAll('[data-aspect="any"]')).toHaveLength(0)
    expect(calc(wrapper).text()).not.toContain('Any aspect')

    await clickTest(wrapper, 'kill-matrix-tile-front-hull')
    const details = byTest(wrapper, 'kill-matrix-details')
    expect(existsByTest(wrapper, 'details-per-shot')).toBe(false)
    expect(existsByTest(wrapper, 'details-conditional')).toBe(false)
    expect(existsByTest(wrapper, 'details-hit-probability')).toBe(false)
    expect(existsByTest(wrapper, 'details-final-tk')).toBe(false)
    expect(byTest(wrapper, 'details-tk-final').text()).toBe('6')
    expect(existsByTest(wrapper, 'details-to-hit')).toBe(false)
    expect(existsByTest(wrapper, 'details-basic-th')).toBe(false)
    expect(existsByTest(wrapper, 'details-modified-th')).toBe(false)
    expect(existsByTest(wrapper, 'details-final-th')).toBe(false)
    expect(details.text()).not.toContain('Final TH#')
    expect(details.text()).not.toContain('To Hit')
    expect(details.findAll('[data-test="details-th-row"]')).toHaveLength(0)
    expect(details.findAll('[data-test="details-threshold"]').length).toBeGreaterThan(0)

    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    expect(breakdownToggle.attributes('aria-expanded')).toBe('true')
    const breakdown = byTest(wrapper, 'tank-to-hit-breakdown')
    expect(breakdown.exists()).toBe(true)
    expect(formulaBox?.nextElementSibling).toBe(breakdown.element)
    const breakdownRows = breakdown.findAll('[data-test="breakdown-row"]')
    expect(breakdownRows.length).toBeGreaterThanOrEqual(2)
    const autoC4Row = breakdownRows.find(
      (row) => row.attributes('data-source') === 'C4' && row.text().includes('Auto'),
    )
    expect(autoC4Row).toBeDefined()
    expect(autoC4Row?.text()).toContain('Auto')
    expect(autoC4Row?.text()).toContain('C.4.1.2')
    expect(breakdown.find('[data-test="breakdown-rule-link"]').exists()).toBe(true)
    expect(byTest(wrapper, 'tank-to-hit-unmodeled-note').text()).toContain('Not modelled')
    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    expect(breakdownToggle.attributes('aria-expanded')).toBe('false')
    expect(existsByTest(wrapper, 'tank-to-hit-breakdown')).toBe(false)

    await clickTest(wrapper, 'condition-buttoned-up')
    await clickTest(wrapper, 'tank-to-hit-breakdown-toggle')
    const manualRow = byTest(wrapper, 'tank-to-hit-breakdown')
      .findAll('[data-test="breakdown-row"]')
      .find((row) => row.attributes('data-case-id') === 'I')
    expect(manualRow).toBeDefined()
    expect(manualRow?.text()).toContain('Case I')
    expect(manualRow?.text()).toContain('Manual')
    expect(manualRow?.attributes('data-source')).toBe('C5')
  })

  it('keeps pure To Kill results independent of hidden Include To Hit conditions while preserving those conditions', async () => {
    const baseline = await setupWorkedExample()
    await setTestValue(baseline.wrapper, 'tank-calculator-range', '5')
    await clickTest(baseline.wrapper, 'kill-matrix-tile-front-hull')
    const baselineTkLine = byTest(baseline.wrapper, 'kill-matrix-tile-front-hull')
      .find('[data-test="kill-matrix-tile-tk-line"]')
      .text()
    const baselineThresholds = byTest(baseline.wrapper, 'kill-matrix-details')
      .findAll('[data-test="details-threshold"]')
      .map((row) => row.text())

    const hidden = await setupWorkedExample()
    await clickTest(hidden.wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(hidden.wrapper, 'tank-calculator-range', '5')
    await clickTest(hidden.wrapper, 'condition-buttoned-up')
    await clickTest(hidden.wrapper, 'condition-target-moving')
    await clickTest(hidden.wrapper, 'tem-increment')
    expect(hidden.store.calculator.conditions.buttonedUp).toBe(true)
    expect(hidden.store.calculator.conditions.targetMoving).toBe(true)
    expect(hidden.store.calculator.conditions.defensiveFirstFire).toBe(true)
    expect(hidden.store.calculator.conditions.tem).toBe(1)

    await clickTest(hidden.wrapper, 'tank-calculator-include-to-hit')
    expect(hidden.store.calculator.includeToHit).toBe(false)
    await clickTest(hidden.wrapper, 'kill-matrix-tile-front-hull')
    expect(
      byTest(hidden.wrapper, 'kill-matrix-tile-front-hull')
        .find('[data-test="kill-matrix-tile-tk-line"]')
        .text(),
    ).toBe(baselineTkLine)
    expect(
      byTest(hidden.wrapper, 'kill-matrix-details')
        .findAll('[data-test="details-threshold"]')
        .map((row) => row.text()),
    ).toEqual(baselineThresholds)
    expect(existsByTest(hidden.wrapper, 'details-hit-probability')).toBe(false)
    expect(existsByTest(hidden.wrapper, 'details-per-shot')).toBe(false)
    expect(existsByTest(hidden.wrapper, 'details-conditional')).toBe(false)
    expect(existsByTest(hidden.wrapper, 'details-to-hit')).toBe(false)
    expect(existsByTest(hidden.wrapper, 'details-final-th')).toBe(false)
    expect(hidden.store.calculator.conditions.buttonedUp).toBe(true)
    expect(hidden.store.calculator.conditions.targetMoving).toBe(true)
    expect(hidden.store.calculator.conditions.tem).toBe(1)
  })

  it('preserves calculator state across Include To Hit toggles and Reference/Calculator switches', async () => {
    const { wrapper, store } = await setupWorkedExample()

    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    await clickTest(wrapper, 'tank-calculator-ammo-APCR')
    await clickTest(wrapper, 'condition-buttoned-up')
    expect(store.calculator.ammo).toBe('APCR')
    expect(store.calculator.conditions.buttonedUp).toBe(true)
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 1 ≤ 10 TH')

    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    expect(store.calculator.includeToHit).toBe(false)
    expect(existsByTest(wrapper, 'tank-calculator-profile-section')).toBe(false)
    expect(existsByTest(wrapper, 'tank-attack-conditions')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(false)
    expect(store.calculator.attackerId).toBe('v-pz4h')
    expect(store.calculator.targetId).toBe('v-t34')
    expect(store.calculator.range).toBe(5)
    expect(store.calculator.ammo).toBe('APCR')
    expect(store.calculator.conditions.buttonedUp).toBe(true)
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').text()).not.toContain('per shot')

    // Hidden To Hit condition is preserved for when Include To Hit is enabled.
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').text()).toContain('83.3%')

    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    expect(store.calculator.includeToHit).toBe(true)
    expect(store.calculator.ammo).toBe('APCR')
    expect(store.calculator.conditions.buttonedUp).toBe(true)
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-pressed')).toBe('true')
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(false)
    expect(byTest(wrapper, 'tank-calculator-profile-summary').text()).toContain('75L')
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'false',
    )

    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('reference')
    await wrapper.find('[data-test="tank-calculator-toggle"]').trigger('click')
    await nextTick()
    expect(store.activeView).toBe('calculator')
    expect(store.calculator.includeToHit).toBe(true)
    expect(store.calculator.conditions.buttonedUp).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-pressed')).toBe('true')
  })

  it('offers manual profile and all units only when Include To Hit is on, with manual profile expanded and collapsible unit profile', async () => {
    const { wrapper, store } = await setupCalculator()

    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    const attackerPicker = byTest(wrapper, 'tank-calculator-attacker-picker')
    await attackerPicker.find('[data-test="tank-calculator-attacker-picker-input"]').trigger('focus')
    await nextTick()
    const allNames = attackerPicker
      .findAll('[role="option"] [data-test="tank-calculator-attacker-picker-option-name"]')
      .map((name) => name.text())
    expect(allNames.join(' ')).toContain('Halftrack')
    expect(allNames.join(' ')).toContain('5cm leGrW 36')
    expect(allNames.join(' ')).toContain('Panzerfaust')
    expect(attackerPicker.find('[role="option"][data-null-option="true"]').text()).toBe(
      'Manual profile',
    )

    const targetPicker = byTest(wrapper, 'tank-calculator-target-picker')
    await targetPicker.find('[data-test="tank-calculator-target-picker-input"]').trigger('focus')
    await nextTick()
    expect(targetPicker.find('[role="option"][data-null-option="true"]').text()).toBe(
      'Manual target',
    )
    expect(
      targetPicker
        .findAll('[role="option"] [data-test="tank-calculator-target-picker-option-name"]')
        .map((name) => name.text())
        .join(' '),
    ).not.toContain('Bazooka')

    // Initial manual profile starts expanded and requires a TH colour.
    expect(store.calculator.attackerId).toBeNull()
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(true)
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-profile-summary').text()).toContain('No TH colour')

    // Selecting a unit collapses the profile and shows a derived summary.
    await selectAttacker(wrapper, 'v-override-gyro')
    expect(store.calculator.profile).toMatchObject({
      caliberMm: 37,
      barrel: null,
      gunType: 't',
      stabilized: true,
      weaponKind: 'gun',
      thColor: 'black',
    })
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(false)
    expect(byTest(wrapper, 'tank-calculator-profile-summary').text()).toBe(
      '37 · T/Gun · Stabilized · Black TH',
    )
    expect(existsByTest(wrapper, 'th-color-derivation')).toBe(false)

    await clickTest(wrapper, 'tank-calculator-profile-toggle')
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-profile')).toBe(true)
    expect(byTest(wrapper, 'th-color-derivation').text()).toContain('override')
    expect(byTest(wrapper, 'tank-to-hit-stabilized').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('aria-pressed')).toBe('true')

    // Captured/non-qualified runtime rules override the per-unit black override to red.
    await clickTest(wrapper, 'condition-captured')
    expect(store.calculator.profile.thColor).toBe('red')
    expect(byTest(wrapper, 'result-th-color').text().toLowerCase()).toContain('red')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'condition-captured')
    await clickTest(wrapper, 'condition-non-qualified')
    expect(store.calculator.profile.thColor).toBe('red')
    await clickTest(wrapper, 'condition-non-qualified')
    expect(store.calculator.conditions).toMatchObject({
      captured: false,
      nonQualified: false,
    })

    // Selecting another unit collapses the profile again.
    await selectAttacker(wrapper, 'v-pz4h')
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(store.calculator.profile.thColor).toBe('black')
    await clickTest(wrapper, 'tank-calculator-profile-toggle')
    expect(byTest(wrapper, 'th-color-verify').text()).toContain('A.25')

    // Manual profile choice expands and requires a colour choice.
    await selectAttacker(wrapper, null)
    expect(store.calculator.attackerId).toBeNull()
    expect(store.calculator.profile.thColor).toBeNull()
    expect(byTest(wrapper, 'tank-calculator-profile-toggle').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(existsByTest(wrapper, 'tank-to-hit-requires-color')).toBe(true)
  })

  it('supports manual profile overrides, reset, TH colour choice, and Area forcing', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    // Selecting a unit collapses; expand and override.
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    await clickTest(wrapper, 'tank-calculator-ammo-APCR')
    await clickTest(wrapper, 'tank-calculator-profile-toggle')
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('Ammo')
    await clickTest(wrapper, 'tank-to-hit-th-color-red')
    expect(store.calculator.profile.thColor).toBe('red')
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('TH colour')
    await setTestValue(wrapper, 'tank-to-hit-caliber', 88)
    expect(byTest(wrapper, 'tank-to-hit-override-state').text()).toContain('Caliber')

    await clickTest(wrapper, 'tank-to-hit-reset-profile')
    expect(store.calculator.profile).toMatchObject({
      caliberMm: 75,
      thColor: 'black',
    })
    expect(store.calculator.ammo).toBe('AP')
    expect(existsByTest(wrapper, 'tank-to-hit-override-state')).toBe(false)

    // Manual profile with no target vehicle: Area target type forces red TH and disables black.
    await selectAttacker(wrapper, null)
    await selectTarget(wrapper, null)
    await clickTest(wrapper, 'tank-to-hit-caliber-increment')
    await setTestValue(wrapper, 'tank-to-hit-caliber', 75)
    await clickTest(wrapper, 'tank-to-hit-barrel-long')
    await clickTest(wrapper, 'tank-to-hit-gun-type-t')
    await clickTest(wrapper, 'tank-calculator-ammo-HE')
    expect(byTest(wrapper, 'tank-to-hit-requires-color').exists()).toBe(true)
    await clickTest(wrapper, 'tank-to-hit-th-color-black')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 0 ≤ 10 TH')
    expect(byTest(wrapper, 'result-probability').text()).toBe('91.7%')
    expect(byTest(wrapper, 'result-ammo').text()).toBe('HE (Ammo)')
    expect(byTest(wrapper, 'result-range').text()).toBe('0–6')

    await clickTest(wrapper, 'tank-to-hit-target-type-area')
    expect(store.calculator.targetType).toBe('area')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-to-hit-th-color-black').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'th-color-area-note').text()).toContain('red')
  })

  it('calculates To Hit-only without a target vehicle and hides manual target controls when a vehicle is selected', async () => {
    const { wrapper, store } = await setupCalculator()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    // Manual profile, no target vehicle: To Hit works, To Kill prompt is shown.
    await clickTest(wrapper, 'tank-to-hit-caliber-increment')
    await setTestValue(wrapper, 'tank-to-hit-caliber', 75)
    await clickTest(wrapper, 'tank-to-hit-barrel-long')
    await clickTest(wrapper, 'tank-to-hit-gun-type-t')
    await clickTest(wrapper, 'tank-to-hit-th-color-black')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-target-required').text()).toBe(
      'Choose a target vehicle for To Kill',
    )
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(false)
    expect(existsByTest(wrapper, 'tank-calculator-manual-target')).toBe(true)

    // Manual target type and size are editable without a target vehicle.
    await clickTest(wrapper, 'tank-to-hit-target-type-infantry')
    await setTestValue(wrapper, 'tank-to-hit-target-size', '2')
    expect(store.calculator.targetType).toBe('infantry')
    expect(store.calculator.targetSize).toBe(2)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)

    // Selecting a target vehicle derives and hides manual target type/size.
    await selectTarget(wrapper, 'v-panther')
    expect(store.calculator.targetId).toBe('v-panther')
    expect(store.calculator.targetType).toBe('vehicle')
    expect(store.calculator.targetSize).toBe(1)
    expect(existsByTest(wrapper, 'tank-calculator-manual-target')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-target-type-infantry')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-target-size')).toBe(false)
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').exists()).toBe(true)
    expect(calc(wrapper).findAll('[data-aspect="any"]')).toHaveLength(0)
    expect(byTest(wrapper, 'details-any').exists()).toBe(false)

    // Clearing the target restores manual target controls and To Hit-only mode.
    await selectTarget(wrapper, null)
    expect(store.calculator.targetId).toBeNull()
    expect(existsByTest(wrapper, 'tank-calculator-manual-target')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-target-required').exists()).toBe(true)
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(false)
  })

  it('derives unfiltered target warnings and mortar Area forcing with a disabled target picker', async () => {
    const { wrapper, store } = await setupCalculator()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    // Non-standard target size warning inline and in result warnings.
    await selectAttacker(wrapper, 'v-pz4h')
    await selectTarget(wrapper, 'v-big')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    expect(store.calculator.targetSize).toBe(3)
    expect(byTest(wrapper, 'tank-to-hit-target-size-warning').text()).toContain('-2')
    expect(byTest(wrapper, 'tank-to-hit-target-size-warning').text()).toContain('+2')
    expect(byTest(wrapper, 'tank-calculator-warnings').text()).toContain(
      'Non-standard target size +3',
    )
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 3 ≤ 10 TH')

    // Mortar attacker forces Area, clears target, and disables the vehicle picker.
    await selectAttacker(wrapper, 'o-mtr')
    expect(store.calculator.profile).toMatchObject({
      caliberMm: 50,
      barrel: 'short',
      weaponKind: 'gun',
      thColor: 'red',
    })
    expect(store.calculator.ammo).toBe('HE')
    expect(store.calculator.targetType).toBe('area')
    expect(store.calculator.targetId).toBeNull()
    expect(existsByTest(wrapper, 'target-type-mortar-note')).toBe(true)
    expect(byTest(wrapper, 'target-type-mortar-note').text()).toContain('Area Target Type')
    expect(byTest(wrapper, 'tank-to-hit-target-type-area').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(byTest(wrapper, 'tank-to-hit-target-type-vehicle').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-to-hit-target-type-infantry').attributes('disabled')).toBeDefined()
    const targetInput = byTest(wrapper, 'tank-calculator-target-picker-input')
    expect(targetInput.attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-target-picker-disabled-reason').text()).toContain(
      'Area Target Type',
    )
    await setTestValue(wrapper, 'tank-calculator-range', '0')
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-warnings').text()).toContain(
      "Area Target Type cannot be used within the firer's own hex",
    )
    expect(byTest(wrapper, 'target-type-area-range-warning').text()).toContain(
      'choose a range of at least 1 hex',
    )

    await setTestValue(wrapper, 'tank-calculator-range', '1')
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-result')).toBe(true)
    await clickTest(wrapper, 'tank-calculator-profile-toggle')
    expect(byTest(wrapper, 'tank-to-hit-th-color-red').attributes('aria-pressed')).toBe('true')
  })

  it('simplifies Moving into ≤3/≤1 chips, moving-infantry FFNAM/FFMO, and internal DFF semantics', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    expect(existsByTest(wrapper, 'condition-defensive-first-fire')).toBe(false)
    await clickTest(wrapper, 'condition-target-moving')
    expect(store.calculator.conditions.targetMoving).toBe(true)
    expect(store.calculator.conditions.defensiveFirstFire).toBe(true)
    expect(existsByTest(wrapper, 'condition-defensive-first-fire')).toBe(false)
    expect(existsByTest(wrapper, 'target-mp-other')).toBe(false)
    const mpButtons = byTest(wrapper, 'target-mp-group').findAll('button')
    expect(mpButtons.map((button) => button.attributes('data-test'))).toEqual([
      'target-mp-lte3',
      'target-mp-lte1',
    ])
    expect(byTest(wrapper, 'target-mp-lte3').text()).toBe('≤3')
    expect(byTest(wrapper, 'target-mp-lte1').text()).toBe('≤1')
    expect(existsByTest(wrapper, 'condition-ffnam')).toBe(false)
    expect(existsByTest(wrapper, 'condition-ffmo')).toBe(false)

    // None of the chips selected: base Case J with DFF set internally.
    expect(store.calculator.conditions.targetMpSpent).toBe('other')
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 2 ≤ 10 TH')

    await clickTest(wrapper, 'target-mp-lte3')
    expect(store.calculator.conditions.targetMpSpent).toBe('lte3')
    expect(byTest(wrapper, 'target-mp-lte3').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'target-mp-lte3')
    expect(store.calculator.conditions.targetMpSpent).toBe('other')
    expect(byTest(wrapper, 'target-mp-lte3').attributes('aria-pressed')).toBe('false')
    await clickTest(wrapper, 'target-mp-lte3')
    await clickTest(wrapper, 'target-mp-lte1')
    expect(store.calculator.conditions.targetMpSpent).toBe('lte1')
    expect(byTest(wrapper, 'target-mp-lte1').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'target-mp-lte1')
    expect(store.calculator.conditions.targetMpSpent).toBe('other')
    expect(store.calculator.conditions.defensiveFirstFire).toBe(true)

    // Moving infantry shows FFNAM/FFMO next to Moving.
    await selectTarget(wrapper, null)
    await clickTest(wrapper, 'tank-to-hit-target-type-infantry')
    expect(existsByTest(wrapper, 'condition-ffnam')).toBe(true)
    expect(existsByTest(wrapper, 'condition-ffmo')).toBe(true)
    expect(byTest(wrapper, 'condition-ffnam').attributes('disabled')).toBeUndefined()
    expect(byTest(wrapper, 'condition-ffmo').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'condition-ffnam')
    await clickTest(wrapper, 'condition-ffmo')
    expect(store.calculator.conditions.ffnam).toBe(true)
    expect(store.calculator.conditions.ffmo).toBe(true)
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 − 2 ≤ 8 TH')

    await clickTest(wrapper, 'conditions-target-other-toggle')
    expect(
      byTest(wrapper, 'conditions-target-other-panel')
        .find('[data-test="condition-hazardous-movement"]')
        .exists(),
    ).toBe(true)
    await clickTest(wrapper, 'condition-hazardous-movement')
    expect(store.calculator.conditions.hazardousMovement).toBe(true)
    expect(byTest(wrapper, 'condition-hazardous-movement').attributes('aria-pressed')).toBe('true')
    expect(store.calculator.conditions.targetMoving).toBe(false)
    expect(store.calculator.conditions.defensiveFirstFire).toBe(false)
    expect(store.calculator.conditions.ffnam).toBe(false)
    expect(store.calculator.conditions.ffmo).toBe(false)
    expect(store.calculator.conditions.targetMpSpent).toBe('other')
    expect(byTest(wrapper, 'conditions-target-other-count').text()).toBe('1 active')
    expect(byTest(wrapper, 'condition-target-moving').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-target-moving-reason').text()).toContain(
      'Hazardous Movement',
    )
  })

  it('renders compact target rows with Moving/acquired, TEM/Hindrance, and Concealed/Bore-Sighted', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    const row1 = byTest(wrapper, 'target-row-1')
    expect(row1.classes()).toContain('flex-wrap')
    expect(row1.find('[data-test="condition-target-moving"]').exists()).toBe(true)
    expect(row1.find('[data-test="condition-concealed"]').exists()).toBe(false)
    expect(row1.find('[data-test="condition-bore-sighted"]').exists()).toBe(false)
    expect(row1.find('[data-test="condition-hazardous-movement"]').exists()).toBe(false)
    expect(existsByTest(wrapper, 'acquired-none')).toBe(false)
    expect(row1.find('[data-test="acquired--1"]').exists()).toBe(true)
    expect(row1.find('[data-test="acquired--2"]').exists()).toBe(true)
    expect(row1.find('[data-test="condition-target-immobilized"]').exists()).toBe(false)

    const acquired1 = byTest(wrapper, 'acquired--1')
    expect(acquired1.find('svg').exists()).toBe(true)
    expect(acquired1.text()).toBe('-1')
    expect(acquired1.attributes('aria-label')).toBe('Acquired -1')
    expect(acquired1.attributes('title')).toBe('Acquired -1')
    expect(acquired1.attributes('aria-pressed')).toBe('false')
    await clickTest(wrapper, 'acquired--1')
    expect(store.calculator.conditions.acquired).toBe('-1')
    expect(byTest(wrapper, 'acquired--1').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'acquired--1')
    expect(store.calculator.conditions.acquired).toBe('none')
    expect(byTest(wrapper, 'acquired--1').attributes('aria-pressed')).toBe('false')

    const acquired2 = byTest(wrapper, 'acquired--2')
    expect(acquired2.find('svg').exists()).toBe(true)
    expect(acquired2.text()).toBe('-2')
    expect(acquired2.attributes('aria-label')).toBe('Acquired -2')
    expect(acquired2.attributes('title')).toBe('Acquired -2')
    await clickTest(wrapper, 'acquired--2')
    expect(store.calculator.conditions.acquired).toBe('-2')
    expect(byTest(wrapper, 'acquired--2').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'acquired--2')
    expect(store.calculator.conditions.acquired).toBe('none')

    await clickTest(wrapper, 'condition-target-moving')
    expect(
      byTest(wrapper, 'target-row-1')
        .find('[data-test="target-mp-group"]')
        .findAll('button')
        .map((button) => button.attributes('data-test')),
    ).toEqual(['target-mp-lte3', 'target-mp-lte1'])

    const row2 = byTest(wrapper, 'target-row-2')
    expect(row2.classes()).toContain('flex-wrap')
    expect(row2.find('[data-test="tem-input"]').exists()).toBe(true)
    expect(row2.find('[data-test="tem-increment"]').exists()).toBe(true)
    expect(row2.find('[data-test="hindrance-input"]').exists()).toBe(true)
    expect(row2.find('[data-test="condition-hindrance-increment"]').exists()).toBe(true)

    const row3 = byTest(wrapper, 'target-row-3')
    expect(row3.classes()).toContain('flex-wrap')
    expect(row3.find('[data-test="condition-concealed"]').exists()).toBe(true)
    expect(row3.find('[data-test="condition-bore-sighted"]').exists()).toBe(true)
    expect(byTest(wrapper, 'condition-concealed').text()).toBe('Concealed')
    expect(byTest(wrapper, 'condition-bore-sighted').text()).toBe('Bore-Sighted')

    expect(existsByTest(wrapper, 'condition-target-immobilized')).toBe(false)
    expect(existsByTest(wrapper, 'condition-target-immobilized-reason')).toBe(false)
  })

  it('collapses Other firer/target modifier groups with active-count badges and preserves exclusions', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    expect(byTest(wrapper, 'conditions-firer-other-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(byTest(wrapper, 'conditions-target-other-toggle').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(existsByTest(wrapper, 'conditions-firer-other-panel')).toBe(false)
    expect(existsByTest(wrapper, 'conditions-target-other-panel')).toBe(false)
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('0 active')
    expect(byTest(wrapper, 'conditions-target-other-count').text()).toBe('0 active')

    await clickTest(wrapper, 'conditions-firer-other-toggle')
    await clickTest(wrapper, 'conditions-target-other-toggle')
    expect(byTest(wrapper, 'conditions-firer-other-panel').exists()).toBe(true)
    expect(byTest(wrapper, 'conditions-target-other-panel').exists()).toBe(true)
    expect(
      byTest(wrapper, 'conditions-firer-other-panel')
        .find('[data-test="condition-spotted-fire"]')
        .exists(),
    ).toBe(false)
    expect(
      byTest(wrapper, 'conditions-firer-other-panel')
        .find('[data-test="condition-cx"]')
        .exists(),
    ).toBe(false)
    expect(
      byTest(wrapper, 'conditions-firer-other-panel')
        .find('[data-test="leadership-input"]')
        .exists(),
    ).toBe(false)

    const firerButtons: Array<[string, keyof typeof store.calculator.conditions]> = [
      ['condition-overstacked', 'overstacked'],
      ['condition-encircled', 'encircled'],
      ['condition-bypass-tca-change', 'bypassTcaChange'],
      ['condition-bypass-tca-equal', 'bypassTcaEqual'],
      ['condition-stun', 'stun'],
      ['condition-firer-in-ocean-heavy-surf', 'firerInOceanHeavySurf'],
    ]
    const targetButtons: Array<[string, keyof typeof store.calculator.conditions]> = [
      ['condition-hazardous-movement', 'hazardousMovement'],
      ['condition-vs-overstacked-personnel', 'vsOverstackedPersonnel'],
      ['condition-vs-motorcyclist', 'vsMotorcyclist'],
      ['condition-vs-cavalry', 'vsCavalry'],
      ['condition-aerial-upper-cliff-cave', 'aerialUpperCliffCave'],
      ['condition-vs-wading-vehicle', 'vsWadingVehicle'],
      ['condition-target-in-ocean-heavy-surf', 'targetInOceanHeavySurf'],
    ]
    expect(
      byTest(wrapper, 'conditions-target-other-panel')
        .find('[data-test="condition-hazardous-movement"]')
        .exists(),
    ).toBe(true)

    for (const [test, field] of firerButtons) {
      const button = byTest(wrapper, test)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).toContain('min-h-8')
      await clickTest(wrapper, test)
      expect(store.calculator.conditions[field]).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      await clickTest(wrapper, test)
      expect(store.calculator.conditions[field]).toBe(false)
    }
    for (const [test, field] of targetButtons) {
      const button = byTest(wrapper, test)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).toContain('min-h-8')
      await clickTest(wrapper, test)
      expect(store.calculator.conditions[field]).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      await clickTest(wrapper, test)
      expect(store.calculator.conditions[field]).toBe(false)
    }

    await clickTest(wrapper, 'condition-spotted-fire')
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('0 active')
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 2 ≤ 10 TH')
    await clickTest(wrapper, 'condition-cx')
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('0 active')
    await clickTest(wrapper, 'condition-cx')
    await clickTest(wrapper, 'condition-overstacked')
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('1 active')
    await clickTest(wrapper, 'condition-vs-cavalry')
    expect(byTest(wrapper, 'conditions-target-other-count').text()).toBe('1 active')
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 1 ≤ 10 TH')

    await clickTest(wrapper, 'conditions-firer-other-toggle')
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('1 active')
    await clickTest(wrapper, 'conditions-firer-other-toggle')
    await clickTest(wrapper, 'condition-overstacked')
    await clickTest(wrapper, 'condition-spotted-fire')

    await clickTest(wrapper, 'condition-bypass-tca-equal')
    expect(store.calculator.conditions.bypassTcaEqual).toBe(true)
    await clickTest(wrapper, 'acquired--1')
    expect(store.calculator.conditions.acquired).toBe('-1')
    expect(store.calculator.conditions.bypassTcaEqual).toBe(false)
    expect(byTest(wrapper, 'condition-bypass-tca-equal').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-bypass-tca-equal-reason').text()).toContain('Case N')
    await clickTest(wrapper, 'acquired--1')
    expect(store.calculator.conditions.acquired).toBe('none')
    expect(byTest(wrapper, 'acquired--1').attributes('aria-pressed')).toBe('false')
    await clickTest(wrapper, 'condition-bypass-tca-equal')
    expect(store.calculator.conditions.bypassTcaEqual).toBe(true)
    await clickTest(wrapper, 'acquired--2')
    expect(store.calculator.conditions.acquired).toBe('-2')
    expect(store.calculator.conditions.bypassTcaEqual).toBe(false)
    await clickTest(wrapper, 'acquired--2')
    expect(store.calculator.conditions.acquired).toBe('none')
  })

  it('toggles firing status without Normal and layers Motion Fire with restricted MP chips', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    expect(existsByTest(wrapper, 'firing-status-normal')).toBe(false)
    expect(store.calculator.conditions.firingStatus).toBe('normal')
    expect(byTest(wrapper, 'firing-status-afph-stationary').text()).toBe('AFPh')
    expect(byTest(wrapper, 'firing-status-bounding-fire').text()).toBe('BFF')
    expect(byTest(wrapper, 'firing-status-motion-fire').text()).toBe('Motion Fire')

    // AFPh toggles Case B on and off back to normal.
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(store.calculator.conditions.firingStatus).toBe('afph-stationary')
    expect(byTest(wrapper, 'firing-status-afph-stationary').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('aria-pressed')).toBe('false')
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(store.calculator.conditions.firingStatus).toBe('normal')
    expect(byTest(wrapper, 'firing-status-afph-stationary').attributes('aria-pressed')).toBe('false')

    // Motion Fire is unavailable until BFF is active.
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('disabled')).toBeDefined()

    // BFF toggles Case C and reveals only the two restricted MP chips on one row.
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.calculator.conditions.firingStatus).toBe('bounding-fire')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(true)
    expect(byTest(wrapper, 'bounding-mp').text()).not.toContain('MP spent in continuous LOS')
    expect(byTest(wrapper, 'bounding-mp').text()).not.toContain('> 3 MP')
    expect(existsByTest(wrapper, 'bounding-mp-gt3')).toBe(false)
    expect(byTest(wrapper, 'bounding-mp-2.5-3').text()).toBe('2.5–3 MP')
    expect(byTest(wrapper, 'bounding-mp-lte2').text()).toBe('≤ 2 MP')
    expect(byTest(wrapper, 'bounding-mp').classes()).not.toContain('flex-wrap')
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('disabled')).toBeUndefined()

    // Clicking an active MP chip clears it back to the internal gt3 default.
    expect(store.calculator.conditions.boundingMpSpent).toBe('gt3')
    await clickTest(wrapper, 'bounding-mp-2.5-3')
    expect(store.calculator.conditions.boundingMpSpent).toBe('2.5-3')
    expect(byTest(wrapper, 'bounding-mp-2.5-3').attributes('aria-pressed')).toBe('true')
    await clickTest(wrapper, 'bounding-mp-2.5-3')
    expect(store.calculator.conditions.boundingMpSpent).toBe('gt3')
    await clickTest(wrapper, 'bounding-mp-lte2')
    expect(store.calculator.conditions.boundingMpSpent).toBe('lte2')
    await clickTest(wrapper, 'bounding-mp-lte2')
    expect(store.calculator.conditions.boundingMpSpent).toBe('gt3')

    // Motion Fire layers on BFF and toggles back to bounding-fire.
    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.calculator.conditions.firingStatus).toBe('motion-fire')
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'result-special-dice-note').text()).toContain('double-lower-dr')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(true)
    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.calculator.conditions.firingStatus).toBe('bounding-fire')
    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.calculator.conditions.firingStatus).toBe('motion-fire')

    // AFPh and BFF are mutually exclusive; turning BFF off clears Motion Fire.
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(store.calculator.conditions.firingStatus).toBe('afph-stationary')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(false)
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.calculator.conditions.firingStatus).toBe('bounding-fire')
    expect(byTest(wrapper, 'firing-status-afph-stationary').attributes('aria-pressed')).toBe('false')
    await clickTest(wrapper, 'firing-status-motion-fire')
    expect(store.calculator.conditions.firingStatus).toBe('motion-fire')
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.calculator.conditions.firingStatus).toBe('normal')
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('disabled')).toBeDefined()
    expect(existsByTest(wrapper, 'bounding-mp')).toBe(false)
  })

  it('disables BFF and Motion Fire for Area while keeping AFPh available', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    await selectTarget(wrapper, null)
    await clickTest(wrapper, 'tank-to-hit-target-type-area')
    expect(store.calculator.targetType).toBe('area')
    expect(byTest(wrapper, 'firing-status-area-reason').text()).toContain('Bounding First Fire')
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'firing-status-bounding-fire').attributes('title')).toBe(
      'Not with Area Target Type',
    )
    expect(byTest(wrapper, 'firing-status-motion-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'firing-status-afph-stationary').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(store.calculator.conditions.firingStatus).toBe('afph-stationary')
  })

  it('renders compact firer rows with short labels, 0-based CA stepper, and numeric Leadership DRM', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    const row1 = byTest(wrapper, 'firer-row-1')
    expect(row1.classes()).toContain('flex-wrap')
    expect(row1.text()).toContain('BU')
    expect(row1.text()).toContain('Pinned')
    expect(row1.text()).toContain('Intensive')
    expect(row1.text()).toContain('Spotted')
    expect(byTest(wrapper, 'condition-buttoned-up').text()).toBe('BU')
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('aria-label')).toBe('Buttoned Up')
    expect(byTest(wrapper, 'condition-buttoned-up').attributes('title')).toBe('Buttoned Up')
    expect(byTest(wrapper, 'condition-intensive-fire').text()).toBe('Intensive')
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('aria-label')).toBe(
      'Intensive Fire',
    )
    expect(byTest(wrapper, 'condition-spotted-fire').text()).toBe('Spotted')
    expect(byTest(wrapper, 'condition-spotted-fire').attributes('aria-label')).toBe('Spotted Fire')
    expect(byTest(wrapper, 'condition-spotted-fire').attributes('title')).toContain('Spotted Fire')
    expect(byTest(wrapper, 'condition-spotted-fire').attributes('title')).toContain('C.9.3.1')

    const row2 = byTest(wrapper, 'firer-row-2')
    expect(row2.classes()).toContain('flex-wrap')
    expect(row2.text()).toContain('CA change')
    expect(existsByTest(wrapper, 'condition-ca-changed')).toBe(false)
    expect(byTest(wrapper, 'ca-hexspines-input').attributes('min')).toBe('0')
    expect(byTest(wrapper, 'ca-hexspines-input').element).toHaveProperty('value', '0')
    expect(store.calculator.conditions.caChanged).toBe(false)
    expect(byTest(wrapper, 'ca-hexspines-decrement').attributes('disabled')).toBeDefined()
    await clickTest(wrapper, 'ca-hexspines-increment')
    expect(store.calculator.conditions.caChanged).toBe(true)
    expect(store.calculator.conditions.caHexspines).toBe(1)
    expect(byTest(wrapper, 'ca-hexspines-input').element).toHaveProperty('value', '1')
    await clickTest(wrapper, 'ca-hexspines-decrement')
    expect(store.calculator.conditions.caChanged).toBe(false)
    expect(store.calculator.conditions.caHexspines).toBe(0)
    await setTestValue(wrapper, 'ca-hexspines-input', 2)
    expect(store.calculator.conditions.caChanged).toBe(true)
    expect(store.calculator.conditions.caHexspines).toBe(2)
    await setTestValue(wrapper, 'ca-hexspines-input', 0)
    expect(store.calculator.conditions.caChanged).toBe(false)
    expect(store.calculator.conditions.caHexspines).toBe(0)

    const row3 = byTest(wrapper, 'firer-row-3')
    expect(row3.classes()).toContain('flex-wrap')
    expect(row3.text()).toContain('CX')
    expect(row3.text()).toContain('Ldr')
    expect(byTest(wrapper, 'leadership-input').element).toHaveProperty('value', '0')
    expect(store.calculator.conditions.leadership).toBe(0)
    await clickTest(wrapper, 'leadership-decrement')
    expect(store.calculator.conditions.leadership).toBe(-1)
    expect(byTest(wrapper, 'leadership-input').element).toHaveProperty('value', '-1')
    await setTestValue(wrapper, 'leadership-input', -2)
    expect(store.calculator.conditions.leadership).toBe(-2)
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 − 2 ≤ 10 TH')
    await setTestValue(wrapper, 'leadership-input', -12)
    expect(store.calculator.conditions.leadership).toBe(-12)
    expect(byTest(wrapper, 'leadership-input').element).toHaveProperty('value', '-12')
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 − 12 ≤ 10 TH')
    expect(byTest(wrapper, 'leadership-decrement').attributes('disabled')).toBeUndefined()
    await clickTest(wrapper, 'leadership-increment')
    expect(store.calculator.conditions.leadership).toBe(-11)
    await setTestValue(wrapper, 'leadership-input', 0)
    expect(store.calculator.conditions.leadership).toBe(0)
    expect(byTest(wrapper, 'result-formula').text()).toBe('2d6 + 0 ≤ 10 TH')
    await clickTest(wrapper, 'condition-spotted-fire')
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('0 active')
    await clickTest(wrapper, 'condition-cx')
    expect(store.calculator.conditions.cx).toBe(true)
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('0 active')

    const row4 = byTest(wrapper, 'firer-row-4')
    expect(row4.classes()).toContain('flex-wrap')
    expect(row4.text()).toContain('Non-Qualified')
    expect(row4.text()).toContain('Captured')
    expect(row4.text()).toContain('Delib. Immobilization')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('aria-label')).toBe(
      'Deliberate Immobilization',
    )
  })

  it('preserves disabled reasons, Case G validation, Hull Down/TEM and other core condition conflicts', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    // Core firing status + disabled reasons.
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.calculator.conditions.firingStatus).toBe('bounding-fire')
    expect(byTest(wrapper, 'bounding-mp').exists()).toBe(true)
    expect(byTest(wrapper, 'ca-hexspines-input').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'ca-hexspines-input').attributes('title')).toContain(
      'Not with Bounding First Fire',
    )
    expect(byTest(wrapper, 'conditions-firer').text()).toContain('Not with Bounding First Fire')
    await clickTest(wrapper, 'firing-status-bounding-fire')
    expect(store.calculator.conditions.firingStatus).toBe('normal')

    // Hull Down in core conflicts with TEM only while To Hit conditions are active.
    await clickTest(wrapper, 'tem-increment')
    expect(store.calculator.conditions.tem).toBe(1)
    expect(byTest(wrapper, 'condition-hull-down').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-hull-down-reason').text()).toContain(
      'Hull Down and TEM cannot both apply — clear TEM to use Hull Down',
    )
    await clickTest(wrapper, 'tem-decrement')
    await clickTest(wrapper, 'condition-hull-down')
    expect(store.calculator.conditions.hullDown).toBe(true)
    expect(byTest(wrapper, 'tem-input').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tem-reason').text()).toContain(
      'Hull Down and TEM cannot both apply — clear Hull Down to use TEM',
    )
    await clickTest(wrapper, 'condition-hull-down')

    // Deliberate Immobilization Case G validation.
    expect(
      byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled'),
    ).toBeUndefined()
    await clickTest(wrapper, 'condition-deliberate-immobilization')
    expect(store.calculator.conditions.deliberateImmobilization).toBe(true)
    expect(byTest(wrapper, 'tank-to-hit-result-notes').text()).toContain('Hull hit only')
    await setTestValue(wrapper, 'tank-calculator-range', '7')
    expect(existsByTest(wrapper, 'tank-to-hit-result-unavailable')).toBe(true)
    expect(byTest(wrapper, 'tank-calculator-warnings').text()).toContain('6 hexes or less')
    await clickTest(wrapper, 'condition-deliberate-immobilization')
    await setTestValue(wrapper, 'tank-calculator-range', '5')
    await setTestValue(wrapper, 'tank-calculator-range', '7')
    expect(byTest(wrapper, 'condition-deliberate-immobilization').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-deliberate-immobilization-reason').text()).toContain(
      '6 hexes or less',
    )
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    // Bore-sighted / Acquired / same-hex (range 0) conflicts.
    await clickTest(wrapper, 'condition-bore-sighted')
    expect(byTest(wrapper, 'acquired--1').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'acquired--2').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'acquired--1').attributes('title')).toContain('Bore-sighted')
    await clickTest(wrapper, 'condition-bore-sighted')
    expect(existsByTest(wrapper, 'condition-same-hex')).toBe(false)
    await setTestValue(wrapper, 'tank-calculator-range', '0')
    expect(byTest(wrapper, 'condition-bore-sighted').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'conditions-target').text()).toContain('fire within hex')
    await setTestValue(wrapper, 'tank-calculator-range', '5')

    // Pinned / Intensive Fire conflict and AFPh restriction.
    await clickTest(wrapper, 'condition-pinned')
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('title')).toContain(
      'Not with Pinned firer',
    )
    expect(byTest(wrapper, 'conditions-firer').text()).toContain('Not with Pinned firer')
    await clickTest(wrapper, 'condition-pinned')
    await clickTest(wrapper, 'firing-status-afph-stationary')
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'condition-intensive-fire').attributes('title')).toContain(
      'Not in the Advance Fire Phase',
    )
    expect(byTest(wrapper, 'conditions-firer').text()).toContain(
      'Not in the Advance Fire Phase',
    )
  })

  it('keeps disabled ammo chips with reasons without an override and preserves engine warnings', async () => {
    const { wrapper, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    expect(byTest(wrapper, 'tank-calculator-ammo-AP').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-calculator-ammo-APCR').attributes('disabled')).toBeUndefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-HEAT').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-SMOKE').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('title')).toContain(
      'APDS is not listed',
    )
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('aria-label')).toContain(
      'APDS is not listed',
    )
    expect(existsByTest(wrapper, 'tank-calculator-ammo-override')).toBe(false)
    expect(existsByTest(wrapper, 'tank-to-hit-ammo-note')).toBe(false)

    await clickTest(wrapper, 'tank-calculator-ammo-APDS')
    expect(store.calculator.ammo).toBe('AP')
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('disabled')).toBeDefined()

    store.calculator.ammo = 'APDS'
    await nextTick()
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('disabled')).toBeUndefined()
    expect(byTest(wrapper, 'tank-calculator-warnings').text()).toContain('APDS ammunition')

    await selectAttacker(wrapper, 'o-bazooka')
    expect(store.calculator.ammo).toBe('HEAT')
    expect(byTest(wrapper, 'tank-calculator-ammo-HEAT').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-calculator-ammo-AP').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-SMOKE').attributes('disabled')).toBeUndefined()

    store.calculator.ammo = 'AP'
    await nextTick()
    expect(byTest(wrapper, 'tank-calculator-ammo-AP').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-calculator-ammo-AP').attributes('disabled')).toBeUndefined()
  })

  it('handles empty, unavailable, unsupported, exception refusal, and long-range states without fake numbers', async () => {
    const empty = await setupCalculator()
    expect(existsByTest(empty.wrapper, 'tank-calculator-empty')).toBe(true)
    expect(existsByTest(empty.wrapper, 'tank-kill-diagram')).toBe(false)
    await selectAttacker(empty.wrapper, 'v-pz4h')
    expect(existsByTest(empty.wrapper, 'tank-calculator-empty')).toBe(true)
    await selectTarget(empty.wrapper, 'v-t34')
    expect(existsByTest(empty.wrapper, 'tank-kill-diagram')).toBe(true)

    const nonVehicle = await setupCalculator()
    nonVehicle.store.calculator.attackerId = 'v-pz4h'
    nonVehicle.store.calculator.targetId = 'o-bazooka'
    nonVehicle.store.calculator.range = 13
    await nextTick()
    expect(existsByTest(nonVehicle.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(byTest(nonVehicle.wrapper, 'kill-matrix-reason').text()).toMatch(/Ordnance|vehicle/i)
    expect(existsByTest(nonVehicle.wrapper, 'tank-kill-diagram')).toBe(false)

    const unusable = await setupCalculator()
    unusable.store.calculator.attackerId = 'v-unusable'
    unusable.store.calculator.targetId = 'v-t34'
    unusable.store.calculator.range = 13
    await nextTick()
    expect(existsByTest(unusable.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(byTest(unusable.wrapper, 'kill-matrix-reason').text()).toMatch(/machine gun/i)

    const badAmmo = await setupWorkedExample()
    badAmmo.store.calculator.ammo = 'HE'
    await nextTick()
    expect(existsByTest(badAmmo.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(byTest(badAmmo.wrapper, 'kill-matrix-reason').text()).toMatch(/HE|out of scope/i)

    const unavailableAmmo = await setupWorkedExample()
    unavailableAmmo.store.calculator.ammo = 'HEAT'
    await nextTick()
    expect(existsByTest(unavailableAmmo.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(byTest(unavailableAmmo.wrapper, 'kill-matrix-reason').text()).toMatch(
      /HEAT ammunition/i,
    )

    const longRange = await setupWorkedExample()
    await setTestValue(longRange.wrapper, 'tank-calculator-range', '79')
    expect(existsByTest(longRange.wrapper, 'tank-kill-diagram')).toBe(true)
    expect(
      byTest(longRange.wrapper, 'kill-matrix-tile-front-hull').attributes('data-available'),
    ).toBe('false')
    expect(byTest(longRange.wrapper, 'kill-matrix-tile-front-hull').text()).toMatch(/NA/i)
    await clickTest(longRange.wrapper, 'kill-matrix-tile-front-hull')
    const longRangeDetails = byTest(longRange.wrapper, 'kill-matrix-details')
    expect(longRangeDetails.text().toLowerCase()).toContain('front hull')
    expect(longRangeDetails.find('[data-test="details-unavailable"]').exists()).toBe(true)
    expect(longRangeDetails.find('[data-test="details-thresholds"]').exists()).toBe(false)
    expect(longRangeDetails.findAll('[data-test="details-threshold"]')).toHaveLength(0)
    expect(longRangeDetails.find('[data-test="details-tk"]').exists()).toBe(true)

    const attackerException = await setupWorkedExample()
    await selectAttacker(attackerException.wrapper, 'v-range-exception')
    await setTestValue(attackerException.wrapper, 'tank-calculator-range', '13')
    expect(existsByTest(attackerException.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(
      byTest(attackerException.wrapper, 'tank-calculator-unavailable').attributes(
        'data-exception-refusal',
      ),
    ).toBe('true')
    expect(byTest(attackerException.wrapper, 'kill-matrix-exception-note').text()).toContain(
      'withheld',
    )
    expect(byTest(attackerException.wrapper, 'kill-matrix-reason').text()).toContain(
      'The MA may fire only at a target within its rear VCA.',
    )
    expect(byTest(attackerException.wrapper, 'tank-calculator-warnings').text()).toContain(
      'The MA may fire only at a target within its rear VCA.',
    )
    expect(existsByTest(attackerException.wrapper, 'tank-kill-diagram')).toBe(false)

    await clickTest(attackerException.wrapper, 'tank-calculator-include-to-hit')
    expect(byTest(attackerException.wrapper, 'tank-to-hit-result-unavailable').exists()).toBe(
      true,
    )
    expect(
      byTest(attackerException.wrapper, 'tank-to-hit-result-unavailable').attributes(
        'data-exception-refusal',
      ),
    ).toBe('true')

    const targetException = await setupWorkedExample()
    await selectTarget(targetException.wrapper, 'v-armor-exception')
    await setTestValue(targetException.wrapper, 'tank-calculator-range', '13')
    expect(existsByTest(targetException.wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(
      byTest(targetException.wrapper, 'tank-calculator-unavailable').attributes(
        'data-exception-refusal',
      ),
    ).toBe('true')
    expect(byTest(targetException.wrapper, 'kill-matrix-reason').text()).toContain(
      'resolved as if against an unarmored target',
    )
    expect(existsByTest(targetException.wrapper, 'tank-kill-diagram')).toBe(false)
  })

  it('uses responsive container-query layout, output above controls below 720px, accessibility, and touch targets', async () => {
    const { wrapper } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    const root = calc(wrapper)
    expect(root.classes()).toContain('@container/tank-calculator')
    const layout = byTest(wrapper, 'tank-calculator-layout')
    expect(layout.classes()).toEqual(
      expect.arrayContaining([
        'flex',
        'flex-col',
        'overflow-y-auto',
        '@min-[720px]/tank-calculator:flex-row',
        '@min-[720px]/tank-calculator:overflow-hidden',
      ]),
    )
    const output = byTest(wrapper, 'tank-calculator-output')
    const controls = byTest(wrapper, 'tank-calculator-controls')
    expect(output.classes()).toEqual(
      expect.arrayContaining([
        'order-1',
        '@min-[720px]/tank-calculator:order-2',
        '@min-[720px]/tank-calculator:min-h-0',
        '@min-[720px]/tank-calculator:w-80',
        '@min-[720px]/tank-calculator:shrink-0',
        '@min-[720px]/tank-calculator:overflow-y-auto',
      ]),
    )
    expect(controls.classes()).toEqual(
      expect.arrayContaining([
        'order-2',
        'min-w-0',
        '@min-[720px]/tank-calculator:order-1',
        '@min-[720px]/tank-calculator:min-h-0',
        '@min-[720px]/tank-calculator:overflow-y-auto',
      ]),
    )
    const occurrences = [
      ...layout.element.className.split(/\s+/),
      ...output.element.className.split(/\s+/),
      ...controls.element.className.split(/\s+/),
    ]
    expect(occurrences).toContain('order-1')
    expect(occurrences).toContain('order-2')
    expect(byTest(wrapper, 'tank-attack-conditions').classes()).toContain(
      '@container/tank-conditions',
    )

    for (const element of root.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }

    expect(byTest(wrapper, 'tank-calculator-attacker-picker-input').classes()).toContain('h-8')
    expect(byTest(wrapper, 'tank-calculator-target-picker-input').classes()).toContain('h-8')
    expect(byTest(wrapper, 'tank-calculator-ammo-HE').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'condition-hull-down').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'tank-calculator-include-to-hit').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'conditions-firer-other-toggle').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'condition-pinned').attributes('aria-pressed')).toBe('false')
    expect(byTest(wrapper, 'firing-status-bounding-fire').classes()).toContain('min-h-8')
    await clickTest(wrapper, 'tank-calculator-profile-toggle')
    expect(byTest(wrapper, 'tank-to-hit-barrel-long').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'tank-calculator-range').attributes('aria-label')).toBe(
      'Range in hexes',
    )
    expect(byTest(wrapper, 'tank-calculator-range-decrement').attributes('aria-label')).toBe(
      'Decrease range',
    )
    expect(byTest(wrapper, 'tank-to-hit-caliber').attributes('aria-label')).toBe(
      'Caliber in millimetres',
    )
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').element.tagName).toBe('BUTTON')
  })

  it('keeps session state across close/reopen and resets through the store', async () => {
    const { wrapper, open, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')
    await clickTest(wrapper, 'tank-calculator-ammo-APCR')
    await clickTest(wrapper, 'conditions-target-other-toggle')
    await clickTest(wrapper, 'conditions-firer-other-toggle')
    await clickTest(wrapper, 'condition-spotted-fire')
    await clickTest(wrapper, 'condition-overstacked')
    await clickTest(wrapper, 'condition-vs-cavalry')
    await setTestValue(wrapper, 'tank-calculator-range', '12')

    expect(store.calculator).toMatchObject({
      attackerId: 'v-pz4h',
      targetId: 'v-t34',
      range: 12,
      ammo: 'APCR',
      includeToHit: true,
    })
    expect(store.calculator.conditions.spottedFire).toBe(true)
    expect(store.calculator.conditions.overstacked).toBe(true)
    expect(store.calculator.conditions.vsCavalry).toBe(true)

    await wrapper.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(open.value).toBe(false)
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)

    open.value = true
    await nextTick()

    expect(store.activeView).toBe('calculator')
    expect(byTest(wrapper, 'tank-calculator-attacker-picker-input').element).toHaveProperty(
      'value',
      'PzKpfw IVH',
    )
    expect(byTest(wrapper, 'tank-calculator-target-picker-input').element).toHaveProperty(
      'value',
      'T-34 M43',
    )
    expect(byTest(wrapper, 'tank-calculator-range').element).toHaveProperty('value', '12')
    expect(byTest(wrapper, 'tank-calculator-ammo-APCR').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-calculator-include-to-hit').attributes('aria-pressed')).toBe(
      'true',
    )
    expect(byTest(wrapper, 'conditions-firer-other-count').text()).toBe('1 active')
    expect(byTest(wrapper, 'conditions-target-other-count').text()).toBe('1 active')
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)

    store.reset()
    await nextTick()
    expect(store.activeView).toBe('reference')
    expect(store.calculator.includeToHit).toBe(false)
    expect(store.calculator.attackerId).toBeNull()
    expect(store.calculator.range).toBe(6)
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
  })

  it('hides native spinners on all Tank Tool numeric inputs while keeping type number', async () => {
    const { wrapper } = await setupCalculator()
    await clickTest(wrapper, 'tank-calculator-include-to-hit')

    for (const testId of [
      'tank-calculator-range',
      'tank-to-hit-target-size',
      'tank-to-hit-caliber',
      'ca-hexspines-input',
      'leadership-input',
      'tem-input',
      'hindrance-input',
    ]) {
      const input = byTest(wrapper, testId)
      expect(input.exists()).toBe(true)
      expect(input.attributes('type')).toBe('number')
      expect(input.classes()).toContain('tank-number-input')
    }
  })
})
