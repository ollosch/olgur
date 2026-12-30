import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FormationDetail from '@/tools/formation-manager/components/FormationDetail.vue'
import UnitStepRow from '@/tools/formation-manager/components/UnitStepRow.vue'
import { dialogStubs } from './helpers/dialogStubs'
import {
  makeFormationRoster,
  makeFormationRosterWithSupportRules,
} from './helpers/formationFixtures'
import type {
  FormationIndependentState,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationState,
  FormationSupportCandidate,
} from '@/tools/formation-manager/types'
import type { FormationDisplayPreferences as DisplayPreferences } from '@/tools/formation-manager/lib/formationDisplayPreferences'

function defaultDisplay(
  overrides: Partial<DisplayPreferences> = {},
): DisplayPreferences {
  return {
    fatigue: true,
    artillery: true,
    msr: true,
    preparedDefense: true,
    done: true,
    ...overrides,
  }
}

function formationFor(
  rosterFormation: FormationRosterFormation,
  overrides: Partial<FormationState> = {},
): FormationState {
  return {
    formationId: rosterFormation.id,
    folder: null,
    fatigue: 0,
    preparedDefense: false,
    msrBlockedLevel: 0,
    done: false,
    assignedArtilleryPoints: 0,
    supportUnitIds: [],
    units: rosterFormation.units.map((unit) => ({
      unitId: unit.id,
      status: 'in_play',
      steps: unit.steps,
    })),
    ...overrides,
  }
}

function supportCandidatesFor(
  rosterFormation: FormationRosterFormation,
  formation: FormationState,
): FormationSupportCandidate[] {
  return rosterFormation.units.map((unit) => ({
    unitId: unit.id,
    name: unit.name,
    source: 'intrinsic',
    steps: formation.units.find((entry) => entry.unitId === unit.id)?.steps ?? unit.steps,
    startingSteps: unit.steps,
    supportOnly: unit.supportOnly,
  }))
}

function mountDetail(
  options: {
    rosterFormation?: FormationRosterFormation
    formation?: FormationState
    independents?: FormationIndependentState[]
    rosterIndependents?: FormationRosterIndependent[]
    unassignedArtilleryPoints?: number
    supportCandidates?: FormationSupportCandidate[]
    display?: DisplayPreferences
  } = {},
) {
  const rosterFormation =
    options.rosterFormation ?? makeFormationRoster().sides[0]!.formations[0]!
  const formation = options.formation ?? formationFor(rosterFormation)
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(FormationDetail, {
    props: {
      formation,
      rosterFormation,
      independents: options.independents ?? [],
      rosterIndependents: options.rosterIndependents ?? [],
      unassignedArtilleryPoints: options.unassignedArtilleryPoints ?? 0,
      supportCandidates:
        options.supportCandidates ?? supportCandidatesFor(rosterFormation, formation),
      display: options.display ?? defaultDisplay(),
    },
    global: { plugins: [pinia], stubs: { ...dialogStubs() } },
  })
}

describe('FormationDetail layout', () => {
  it('places an edit toggle next to the close button with pressed state and accessible label', async () => {
    const wrapper = mountDetail()
    const edit = wrapper.find('[data-test="formation-detail-edit-toggle"]')
    const close = wrapper.find('[data-test="close-formation-detail"]')

    expect(edit.exists()).toBe(true)
    expect(close.exists()).toBe(true)
    expect(edit.element.parentElement).toBe(close.element.parentElement)
    expect(
      edit.element.compareDocumentPosition(close.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(wrapper.find('header').findAll('button').map((button) => button.attributes('data-test'))).toEqual([
      'formation-detail-edit-toggle',
      'close-formation-detail',
    ])
    expect(edit.attributes('type')).toBe('button')
    expect(edit.attributes('aria-pressed')).toBe('false')
    expect(edit.attributes('aria-label')).toBe('Edit formation controls')
    expect(edit.attributes('title')).toBe('Edit formation controls')
    expect(edit.find('svg').exists()).toBe(true)

    await edit.trigger('click')
    expect(edit.attributes('aria-pressed')).toBe('true')

    await edit.trigger('click')
    expect(edit.attributes('aria-pressed')).toBe('false')
  })

  it('hides move-to-waiting and Waiting / Arrivals while edit mode is off and reveals them when toggled on', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, {
      units: [
        { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
        { unitId: '37-arm-bn', status: 'waiting', steps: 2 },
      ],
    })
    const wrapper = mountDetail({ rosterFormation, formation })
    const moveToWaiting = () =>
      wrapper.find(
        '[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="formation-unit-move-to-waiting"]',
      )

    expect(moveToWaiting().exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-unit-move-into-play"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-unit-row"][data-unit-id="37-arm-bn"]').exists()).toBe(
      false,
    )

    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')

    expect(moveToWaiting().exists()).toBe(true)
    expect(moveToWaiting().attributes('aria-label')).toBe('Move 10 Arm Inf Bn to waiting')
    const waitingSection = wrapper.find('[data-test="formation-waiting-section"]')
    expect(waitingSection.exists()).toBe(true)
    expect(waitingSection.text()).toContain('Waiting / Arrivals')
    const waitingRow = waitingSection.find(
      '[data-test="formation-waiting-row"][data-unit-id="37-arm-bn"]',
    )
    expect(waitingRow.exists()).toBe(true)
    expect(waitingRow.text()).toContain('37 Arm Bn')
    const intoPlay = waitingRow.find('[data-test="formation-unit-move-into-play"]')
    expect(intoPlay.exists()).toBe(true)
    expect(intoPlay.attributes('aria-label')).toBe('Move 37 Arm Bn into play')

    await moveToWaiting().trigger('click')
    await intoPlay.trigger('click')
    expect(wrapper.emitted('update-unit-status')).toEqual([
      ['10-arm-inf-bn', 'waiting'],
      ['37-arm-bn', 'in_play'],
    ])
  })

  it('leaves step steppers, Support, markers, and independent unassign available regardless of edit mode and gates remove and the artillery stepper behind edit mode', async () => {
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    const rosterIndependents = roster.sides[0]!.independents
    const formation = formationFor(rosterFormation, {
      supportUnitIds: ['37-arm-bn'],
    })
    const independents: FormationIndependentState[] = [
      {
        unitId: '602-td-bn',
        status: 'in_play',
        steps: 3,
        assignedFormationId: 'cca-4-arm-bde',
      },
    ]
    const wrapper = mountDetail({ rosterFormation, formation, independents, rosterIndependents })

    const expectAlwaysAvailable = () => {
      expect(wrapper.find('[data-test="formation-markers"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="formation-support-open-picker"]').exists()).toBe(true)
      expect(
        wrapper.find(
          '[data-test="formation-support-row"][data-unit-id="37-arm-bn"] [data-test="unit-step-increase"]',
        ).exists(),
      ).toBe(true)
      expect(
        wrapper.find(
          '[data-test="formation-unit-row"][data-unit-id="10-arm-inf-bn"] [data-test="unit-step-decrease"]',
        ).exists(),
      ).toBe(true)
      expect(
        wrapper.find(
          '[data-test="formation-unit-row"][data-unit-id="602-td-bn"] [data-test="formation-unit-unassign"]',
        ).exists(),
      ).toBe(true)
    }

    expectAlwaysAvailable()
    expect(wrapper.find('[data-test="formation-unit-move-to-waiting"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-waiting-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="remove-formation"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(false)

    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')

    expectAlwaysAvailable()
    expect(wrapper.find('[data-test="formation-unit-move-to-waiting"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-waiting-section"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="remove-formation"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(true)
  })

  it('resets edit mode to off on close and when the formation changes', async () => {
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation)
    const wrapper = mountDetail({ rosterFormation, formation })
    const edit = () => wrapper.find('[data-test="formation-detail-edit-toggle"]')
    const waitingSection = () => wrapper.find('[data-test="formation-waiting-section"]')

    await edit().trigger('click')
    expect(edit().attributes('aria-pressed')).toBe('true')
    expect(waitingSection().exists()).toBe(true)

    await wrapper.find('[data-test="close-formation-detail"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(waitingSection().exists()).toBe(false)

    await edit().trigger('click')
    expect(edit().attributes('aria-pressed')).toBe('true')
    expect(waitingSection().exists()).toBe(true)

    const nextRosterFormation = roster.sides[0]!.formations[1]!
    const nextFormation = formationFor(nextRosterFormation)
    await wrapper.setProps({
      rosterFormation: nextRosterFormation,
      formation: nextFormation,
      supportCandidates: supportCandidatesFor(nextRosterFormation, nextFormation),
    })
    await nextTick()

    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(waitingSection().exists()).toBe(false)
  })

  it('renders header AV and Non-AV counts without an overall total or step-line bars', () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, {
      units: [
        { unitId: '10-arm-inf-bn', status: 'in_play', steps: 2 },
        { unitId: '37-arm-bn', status: 'in_play', steps: 1 },
      ],
    })
    const wrapper = mountDetail({ rosterFormation, formation })

    expect(wrapper.find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 1/3 · Non-AV 2/4',
    )
    expect(wrapper.find('[data-test="formation-detail-step-bar"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-step-line"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('3 / 7')
    expect(wrapper.find('[data-test="formation-detail"]').text()).toContain('CCA/4 Arm Bde')
    expect(wrapper.find('[data-test="formation-detail-colour"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-markers"]').exists()).toBe(true)
  })

  it('shows only icon and total on the marker line outside edit mode and the full artillery row in edit mode', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, { assignedArtilleryPoints: 2 })
    const wrapper = mountDetail({
      rosterFormation,
      formation,
      unassignedArtilleryPoints: 5,
    })

    const markers = wrapper.find('[data-test="formation-markers"]')
    const compact = markers.find('[data-test="formation-artillery-compact"]')
    expect(compact.exists()).toBe(true)
    expect(compact.find('[data-test="formation-artillery-icon"]').exists()).toBe(true)
    expect(compact.find('[data-test="formation-artillery-total"]').text()).toBe('4')
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(false)

    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')

    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(false)
    const control = wrapper.find('[data-test="formation-artillery-control"]')
    expect(control.exists()).toBe(true)
    expect(control.find('[data-test="formation-artillery-icon"]').exists()).toBe(true)
    expect(control.text()).not.toContain('Artillery')
    expect(control.text()).not.toContain('Intrinsic')
    expect(control.text()).not.toContain('Total')
    expect(control.text()).not.toContain('Pool')
    expect(control.text()).not.toContain('Assigned')
    expect(control.find('[data-test="formation-artillery-pool"]').exists()).toBe(false)

    const stepper = control.find('[data-test="formation-artillery-stepper"]')
    expect(stepper.exists()).toBe(true)
    expect(stepper.findAll('button').map((button) => button.attributes('data-test'))).toEqual([
      'formation-artillery-decrease',
      'formation-artillery-increase',
    ])
    const value = stepper.find('[data-test="formation-artillery-value"]')
    expect(value.element.tagName).toBe('SPAN')
    expect(value.text()).toBe('2')
    expect(value.attributes('disabled')).toBeUndefined()
    expect(stepper.attributes('aria-label')).toBe(
      'Artillery: Intrinsic 2, Assigned 2, Total 4, Pool 5',
    )
    expect(stepper.attributes('title')).toBe(
      'Artillery: Intrinsic 2, Assigned 2, Total 4, Pool 5',
    )

    const summary = control.find('[data-test="formation-artillery-summary"]')
    expect(summary.text()).toBe('+ 2 : 4')
    const intrinsic = control.find('[data-test="formation-artillery-intrinsic"]')
    expect(intrinsic.element.tagName).toBe('SPAN')
    expect(intrinsic.text()).toBe('2')
    const total = control.find('[data-test="formation-artillery-total"]')
    expect(total.text()).toBe('4')
    expect(total.classes()).toContain('font-bold')
    expect(total.classes()).toContain('tabular-nums')
    expect(total.classes()).toContain('text-[11px]')
    expect(total.classes()).toContain('text-foreground')
  })

  it('preserves artillery disabled states, assign/unassign emissions, display-only assigned value, and read-only intrinsic', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const wrapper = mountDetail({
      rosterFormation,
      formation: formationFor(rosterFormation),
      unassignedArtilleryPoints: 0,
    })
    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')

    expect(
      wrapper.find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper.find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    const value = () => wrapper.find('[data-test="formation-artillery-value"]')
    expect(value().element.tagName).toBe('SPAN')
    expect(value().text()).toBe('0')
    expect(value().attributes('disabled')).toBeUndefined()

    await wrapper.setProps({
      formation: formationFor(rosterFormation, { assignedArtilleryPoints: 2 }),
      unassignedArtilleryPoints: 1,
    })
    await nextTick()

    expect(
      wrapper.find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeUndefined()
    expect(
      wrapper.find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeUndefined()
    expect(wrapper.find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(wrapper.find('[data-test="formation-artillery-total"]').text()).toBe('4')
    expect(value().text()).toBe('2')
    expect(value().element.tagName).toBe('SPAN')

    await wrapper.find('[data-test="formation-artillery-increase"]').trigger('click')
    await wrapper.find('[data-test="formation-artillery-decrease"]').trigger('click')
    expect(wrapper.emitted('assign-artillery')).toHaveLength(1)
    expect(wrapper.emitted('unassign-artillery')).toHaveLength(1)

    await value().trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="formation-artillery-value"]').text()).toBe('2')
  })

  it('hides the artillery row via display preferences and keeps the assigned value display-only', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, { assignedArtilleryPoints: 2 })
    const wrapper = mountDetail({
      rosterFormation,
      formation,
      display: defaultDisplay({ artillery: false }),
    })

    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    await wrapper.setProps({ display: defaultDisplay({ artillery: true }) })
    await nextTick()
    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="formation-artillery-total"]').text()).toBe('4')
    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    expect(wrapper.find('[data-test="formation-artillery-compact"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(true)
    const value = wrapper.find('[data-test="formation-artillery-value"]')
    expect(value.element.tagName).toBe('SPAN')
    expect(value.text()).toBe('2')
    expect(value.attributes('disabled')).toBeUndefined()
  })

  it('excludes all in-Support units from Units while preserving Support rows, totals, and locking', async () => {
    const rosterFormation = makeFormationRosterWithSupportRules().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, {
      supportUnitIds: ['cca-support-only', '37-arm-bn'],
    })
    const candidates = supportCandidatesFor(rosterFormation, formation)
    const wrapper = mountDetail({
      rosterFormation,
      formation,
      supportCandidates: candidates,
    })

    const unitRowIds = () =>
      wrapper
        .findAll('[data-test="formation-unit-row"]')
        .map((row) => row.attributes('data-unit-id'))
    const supportRowIds = () =>
      wrapper
        .findAll('[data-test="formation-support-row"]')
        .map((row) => row.attributes('data-unit-id'))

    expect(unitRowIds()).toEqual(['10-arm-inf-bn'])
    expect(wrapper.find('[data-test="formation-unit-count"]').text()).toBe('1 units')
    expect(supportRowIds()).toEqual(['cca-support-only', '37-arm-bn'])
    expect(wrapper.find('[data-test="formation-support-remove"]').exists()).toBe(false)
    const supportButton = wrapper.find('[data-test="formation-support-open-picker"]')
    expect(supportButton.text()).toBe('(un)assign')
    expect(supportButton.attributes('aria-label')).toBe('(un)assign support')
    expect(supportButton.attributes('title')).toBe('(un)assign support')
    expect(wrapper.find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 5/5 · Non-AV 4/4',
    )

    await supportButton.trigger('click')
    await nextTick()
    const lockedOption = wrapper.find(
      '[data-test="support-picker-option"][data-unit-id="cca-support-only"]',
    )
    expect(lockedOption.attributes('disabled')).toBeDefined()
    await wrapper
      .find('[data-test="support-picker-option"][data-unit-id="37-arm-bn"]')
      .trigger('click')
    expect(wrapper.emitted('toggle-support')).toEqual([['37-arm-bn']])
    await wrapper.find('[data-test="support-picker-done"]').trigger('click')
    await nextTick()

    await wrapper.setProps({
      formation: { ...formation, supportUnitIds: ['cca-support-only'] },
    })
    await nextTick()
    expect(unitRowIds()).toEqual(['10-arm-inf-bn', '37-arm-bn'])
    expect(wrapper.find('[data-test="formation-unit-count"]').text()).toBe('2 units')
    expect(supportRowIds()).toEqual(['cca-support-only'])
    expect(wrapper.find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 5/5 · Non-AV 4/4',
    )
  })
})

describe('UnitStepRow layout', () => {
  it('uses a named component container query, stretches pips across available width, and keeps the step count centered in its own column', () => {
    const wrapper = mount(UnitStepRow, {
      props: {
        unitId: 'unit-1',
        name: 'Unit One',
        steps: 3,
        startingSteps: 4,
      },
    })

    const row = wrapper.find('[data-test="unit-step-row"]')
    expect(row.classes()).toContain('@container/unit-row')

    const bands = wrapper.find('[data-test="unit-step-bands"]')
    expect(bands.classes()).toContain('flex-col')
    expect(bands.classes()).toContain('@min-[240px]/unit-row:flex-row')

    const pips = wrapper.find('[data-test="unit-step-pips"]')
    expect(pips.exists()).toBe(true)
    expect(pips.classes()).toContain('w-full')
    expect(pips.classes()).toContain('min-w-0')
    expect(pips.classes()).toContain('@min-[240px]/unit-row:flex-1')
    expect(pips.classes()).not.toContain('max-w-32')
    for (const pip of pips.findAll('[data-step-pip]')) {
      expect(pip.classes()).toContain('flex-1')
      expect(pip.classes()).toContain('min-w-0')
    }

    const count = wrapper.find('[data-test="unit-step-count"]')
    expect(count.classes()).toContain('text-center')
    expect(count.classes()).toContain('tabular-nums')
    expect(count.classes()).toContain('shrink-0')
    expect(count.classes()).toContain('w-12')
    expect(count.text()).toBe('3 / 4')

    const name = wrapper.find('[data-test="unit-step-name"]')
    const slot = wrapper.find('[data-test="unit-badge-slot"]')
    expect(
      name.element.compareDocumentPosition(slot.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      bands.element.compareDocumentPosition(count.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('puts Assigned in the same inline badge slot as Dead, with Dead first, and keeps 28px action buttons', () => {
    const wrapper = mount(UnitStepRow, {
      props: {
        unitId: 'unit-1',
        name: 'Unit One',
        steps: 0,
        startingSteps: 4,
        assigned: true,
      },
    })

    const slot = wrapper.find('[data-test="unit-badge-slot"]')
    expect(slot.exists()).toBe(true)
    const slotChildren = slot.findAll('[data-test]').map((child) => child.attributes('data-test'))
    expect(slotChildren).toEqual(['unit-loss-state', 'formation-unit-assigned-badge'])
    expect(slot.find('[data-test="unit-loss-state"]').text()).toBe('Dead')
    expect(slot.find('[data-test="formation-unit-assigned-badge"]').text()).toBe('Assigned')

    const name = wrapper.find('[data-test="unit-step-name"]')
    expect(
      name.element.compareDocumentPosition(slot.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    for (const selector of ['unit-step-decrease', 'unit-step-increase']) {
      const button = wrapper.find(`[data-test="${selector}"]`)
      expect(button.classes()).toContain('h-7')
      expect(button.classes()).toContain('w-7')
      expect(button.classes()).toContain('shrink-0')
    }
  })
})
