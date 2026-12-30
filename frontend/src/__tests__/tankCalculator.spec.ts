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

import TankToolSurface from '@/tools/tank/components/TankToolSurface.vue'
import { useContentStore } from '@/stores/content'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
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
  content: Partial<import('@/tools/tank/types').NormalizedVehicle>,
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

  it('defaults to given-hit To Kill mode with picker eligibility and no To Hit controls', async () => {
    const { wrapper, store } = await setupCalculator()

    expect(calc(wrapper).exists()).toBe(true)
    expect(wrapper.find('[data-test="tank-calculator-toggle"]').classes()).toContain('ml-auto')
    expect(store.calculator).toEqual({
      attackerId: null,
      targetId: null,
      range: 6,
      ammo: 'AP',
      hullDown: false,
    })
    for (const removed of [
      'tank-calculator-include-to-hit',
      'tank-calculator-profile-section',
      'tank-attack-conditions',
      'tank-to-hit-result',
      'tank-calculator-manual-target',
      'condition-hull-down-reason',
    ]) {
      expect(existsByTest(wrapper, removed)).toBe(false)
    }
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

  it('renders given-hit facing cards, trimmed details, and a collapsed legend at the bottom', async () => {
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

    expect(frontHull.text()).toContain('27.8%')
    expect(frontHull.text()).toContain('TK# 6 (27.8%)')
    expect(frontHull.attributes('data-available')).toBe('true')
    expect(frontHull.attributes('data-probability-band')).toBe('low')
    expect(frontHull.find('[data-test="kill-matrix-tile-headline"]').text()).toBe('27.8%')
    expect(frontHull.find('[data-test="kill-matrix-tile-tk-line"]').text()).toBe(
      'TK# 6 (27.8%)',
    )
    expect(sideHull.text()).toContain('91.7%')
    expect(sideHull.text()).toContain('TK# 11 (91.7%)')
    expect(rearHull.text()).toContain('97.2%')
    expect(rearHull.text()).toContain('TK# 12 (97.2%)')
    expect(frontTurret.text()).toContain('27.8%')

    expect(calc(wrapper).findAll('[data-test="kill-matrix-tile-band"]')).toHaveLength(0)
    expect(calc(wrapper).findAll('[data-aspect="any"]')).toHaveLength(0)
    expect(calc(wrapper).text()).not.toContain('Any aspect')

    const frontHullLabel = frontHull.attributes('aria-label') ?? ''
    expect(frontHullLabel).toContain('PzKpfw IVH')
    expect(frontHullLabel).toContain('T-34 M43')
    expect(frontHullLabel.toLowerCase()).toContain('front hull')
    expect(frontHullLabel).toContain('27.8%')
    expect(frontHullLabel.toLowerCase()).toContain('given hit')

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
    expect(legend.text()).toContain('Burning Wreck')
    expect(legend.text()).toContain('Eliminated')
    expect(legend.text()).toMatch(/Dud/i)
    expect(legend.text()).toMatch(/Critical Hit/i)
    expect(legend.text()).toMatch(/Direct fire/i)
    expect(legend.text()).toMatch(/Hull Down/i)
    expect(legend.text()).not.toContain('Include To Hit')
    expect(legend.text()).not.toContain('TH conditions')
    expect(legend.find('[data-test="kill-matrix-probability-legend"]').exists()).toBe(true)

    expect(existsByTest(wrapper, 'kill-matrix-details-empty')).toBe(true)
    await clickTest(wrapper, 'kill-matrix-tile-front-hull')
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').attributes('aria-pressed')).toBe('true')
    expect(details.text().toLowerCase()).toContain('front hull')
    expect(details.text()).not.toContain('PzKpfw IVH')
    expect(details.text()).not.toContain('T-34 M43')
    expect(details.text()).not.toContain('Per shot')
    expect(details.text()).not.toContain('Given hit')
    expect(details.text()).not.toContain('Hit probability')
    expect(byTest(wrapper, 'details-basic-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-modified-tk').text()).toBe('17')
    expect(byTest(wrapper, 'details-tk-final').text()).toBe('6')
    expect(byTest(wrapper, 'details-case-a').text()).toBe('0')
    expect(byTest(wrapper, 'details-case-d').text()).toBe('0')
    expect(byTest(wrapper, 'details-af').text()).toBe('11')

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
    const rowLabels = ['Burning Wreck', 'Eliminated', 'Immobilize (hull)', 'Possible Shock', 'Dud', 'No effect']
    for (const [index, label] of rowLabels.entries()) {
      expect(rows[index]?.text()).toContain(label)
    }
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

  it('keeps Hull Down available and makes hull cells unavailable', async () => {
    const { wrapper, store } = await setupWorkedExample()

    await clickTest(wrapper, 'condition-hull-down')
    expect(store.calculator.hullDown).toBe(true)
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
  })

  it('keeps disabled ammo chips with reasons without an override and preserves engine warnings', async () => {
    const { wrapper, store } = await setupWorkedExample()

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

    await clickTest(wrapper, 'tank-calculator-ammo-APDS')
    expect(store.calculator.ammo).toBe('AP')
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('disabled')).toBeDefined()

    store.calculator.ammo = 'APDS'
    await nextTick()
    expect(byTest(wrapper, 'tank-calculator-ammo-APDS').attributes('disabled')).toBeUndefined()
    expect(existsByTest(wrapper, 'tank-calculator-unavailable')).toBe(true)
    expect(byTest(wrapper, 'kill-matrix-reason').text()).toContain('APDS ammunition')

    await selectAttacker(wrapper, 'o-bazooka')
    expect(store.calculator.ammo).toBe('HEAT')
    expect(byTest(wrapper, 'tank-calculator-ammo-HEAT').attributes('aria-pressed')).toBe('true')
    expect(byTest(wrapper, 'tank-calculator-ammo-AP').attributes('disabled')).toBeDefined()
    expect(byTest(wrapper, 'tank-calculator-ammo-SMOKE').attributes('disabled')).toBeUndefined()
  })

  it('handles empty, unavailable, unsupported, and long-range states without fake numbers', async () => {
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
    expect(longRangeDetails.find('[data-test="details-tk"]').exists()).toBe(true)
  })

  it('does not withhold results for unit exceptions after removing To Hit exception adjudication', async () => {
    const attackerException = await setupWorkedExample()
    await selectAttacker(attackerException.wrapper, 'v-range-exception')
    await setTestValue(attackerException.wrapper, 'tank-calculator-range', '13')
    expect(existsByTest(attackerException.wrapper, 'tank-calculator-unavailable')).toBe(false)
    expect(existsByTest(attackerException.wrapper, 'tank-kill-diagram')).toBe(true)

    const targetException = await setupWorkedExample()
    await selectTarget(targetException.wrapper, 'v-armor-exception')
    await setTestValue(targetException.wrapper, 'tank-calculator-range', '13')
    expect(existsByTest(targetException.wrapper, 'tank-calculator-unavailable')).toBe(false)
    expect(existsByTest(targetException.wrapper, 'tank-kill-diagram')).toBe(true)
  })

  it('uses responsive container-query layout, output above controls below 720px, accessibility, and touch targets', async () => {
    const { wrapper } = await setupWorkedExample()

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
        '@min-[720px]/tank-calculator:w-80',
        '@min-[720px]/tank-calculator:min-h-0',
        '@min-[720px]/tank-calculator:shrink-0',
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

    for (const element of root.findAll('*')) {
      for (const className of element.classes()) {
        expect(className).not.toMatch(/^(sm|md|lg|xl|2xl):/)
      }
    }

    expect(byTest(wrapper, 'tank-calculator-attacker-picker-input').classes()).toContain('h-8')
    expect(byTest(wrapper, 'tank-calculator-target-picker-input').classes()).toContain('h-8')
    expect(byTest(wrapper, 'tank-calculator-ammo-HE').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'condition-hull-down').classes()).toContain('min-h-8')
    expect(byTest(wrapper, 'tank-calculator-range').attributes('aria-label')).toBe(
      'Range in hexes',
    )
    expect(byTest(wrapper, 'tank-calculator-range-decrement').attributes('aria-label')).toBe(
      'Decrease range',
    )
    expect(byTest(wrapper, 'kill-matrix-tile-front-hull').element.tagName).toBe('BUTTON')
  })

  it('keeps session state across close/reopen and resets through the store', async () => {
    const { wrapper, open, store } = await setupWorkedExample()
    await clickTest(wrapper, 'tank-calculator-ammo-APCR')
    await clickTest(wrapper, 'condition-hull-down')
    await setTestValue(wrapper, 'tank-calculator-range', '12')

    expect(store.calculator).toMatchObject({
      attackerId: 'v-pz4h',
      targetId: 'v-t34',
      range: 12,
      ammo: 'APCR',
      hullDown: true,
    })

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
    expect(byTest(wrapper, 'condition-hull-down').attributes('aria-pressed')).toBe('true')
    expect(existsByTest(wrapper, 'tank-kill-diagram')).toBe(true)

    store.reset()
    await nextTick()
    expect(store.activeView).toBe('reference')
    expect(store.calculator).toEqual({
      attackerId: null,
      targetId: null,
      range: 6,
      ammo: 'AP',
      hullDown: false,
    })
    expect(wrapper.find('[data-test="tank-reference"]').exists()).toBe(true)
  })

  it('hides native spinners on Tank Tool numeric inputs while keeping type number', async () => {
    const { wrapper } = await setupWorkedExample()

    const input = byTest(wrapper, 'tank-calculator-range')
    expect(input.exists()).toBe(true)
    expect(input.attributes('type')).toBe('number')
    expect(input.classes()).toContain('tank-number-input')
    for (const removed of [
      'tank-to-hit-target-size',
      'tank-to-hit-caliber',
      'ca-hexspines-input',
      'leadership-input',
      'tem-input',
      'hindrance-input',
    ]) {
      expect(existsByTest(wrapper, removed)).toBe(false)
    }
  })
})
