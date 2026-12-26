import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FormationDetail from '@/components/formations/FormationDetail.vue'
import UnitStepRow from '@/components/formations/UnitStepRow.vue'
import { dialogStubs } from './helpers/dialogStubs'
import {
  makeFormationRoster,
  makeFormationRosterWithSupportRules,
} from './helpers/formationFixtures'
import type {
  FormationArtilleryDestination,
  FormationRosterFormation,
  FormationState,
  FormationSupportCandidate,
} from '@/types/formation'
import type { FormationDisplayPreferences as DisplayPreferences } from '@/lib/formationDisplayPreferences'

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
    unassignedArtilleryPoints?: number
    artilleryDestinations?: FormationArtilleryDestination[]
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
      unassignedArtilleryPoints: options.unassignedArtilleryPoints ?? 0,
      artilleryDestinations: options.artilleryDestinations ?? [],
      supportCandidates:
        options.supportCandidates ?? supportCandidatesFor(rosterFormation, formation),
      display: options.display ?? defaultDisplay(),
    },
    global: { plugins: [pinia], stubs: { ...dialogStubs() } },
  })
}

describe('FormationDetail layout', () => {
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

  it('renders the compact artillery row with icon, ordered stepper, display-only intrinsic, and highlighted total', () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, { assignedArtilleryPoints: 2 })
    const wrapper = mountDetail({
      rosterFormation,
      formation,
      unassignedArtilleryPoints: 5,
      artilleryDestinations: [
        {
          formationId: '35-inf-div',
          name: '35 Inf Div',
          assignedArtilleryPoints: 0,
          intrinsicArtillery: 2,
        },
      ],
    })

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
      'formation-artillery-increase',
      'formation-artillery-value',
      'formation-artillery-decrease',
    ])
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

  it('preserves artillery disabled states, assign/unassign emissions, move dialog, and read-only intrinsic', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const wrapper = mountDetail({
      rosterFormation,
      formation: formationFor(rosterFormation),
      unassignedArtilleryPoints: 0,
      artilleryDestinations: [
        {
          formationId: '35-inf-div',
          name: '35 Inf Div',
          assignedArtilleryPoints: 0,
          intrinsicArtillery: 2,
        },
      ],
    })

    expect(
      wrapper.find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper.find('[data-test="formation-artillery-value"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper.find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(wrapper.find('[data-test="artillery-move-dialog"]').exists()).toBe(false)

    await wrapper.setProps({
      formation: formationFor(rosterFormation, { assignedArtilleryPoints: 2 }),
      unassignedArtilleryPoints: 1,
    })
    await nextTick()

    expect(
      wrapper.find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeUndefined()
    expect(
      wrapper.find('[data-test="formation-artillery-value"]').attributes('disabled'),
    ).toBeUndefined()
    expect(
      wrapper.find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeUndefined()
    expect(wrapper.find('[data-test="formation-artillery-intrinsic"]').text()).toBe('2')
    expect(wrapper.find('[data-test="formation-artillery-total"]').text()).toBe('4')
    expect(wrapper.find('[data-test="formation-artillery-value"]').text()).toBe('2')

    await wrapper.find('[data-test="formation-artillery-increase"]').trigger('click')
    await wrapper.find('[data-test="formation-artillery-decrease"]').trigger('click')
    expect(wrapper.emitted('assign-artillery')).toHaveLength(1)
    expect(wrapper.emitted('unassign-artillery')).toHaveLength(1)

    await wrapper.find('[data-test="formation-artillery-value"]').trigger('click')
    await nextTick()
    const dialog = wrapper.find('[data-test="artillery-move-dialog"]')
    expect(dialog.exists()).toBe(true)
    expect(dialog.text()).toContain('Move assigned artillery point')
    await dialog.find('[data-test="artillery-move-option"][data-formation-id="35-inf-div"]').trigger('click')
    await nextTick()
    expect(wrapper.emitted('move-artillery')).toEqual([['35-inf-div']])
    expect(wrapper.find('[data-test="artillery-move-dialog"]').exists()).toBe(false)
  })

  it('disables the move button when there are no other destinations and hides the row via display preferences', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const formation = formationFor(rosterFormation, { assignedArtilleryPoints: 2 })
    const wrapper = mountDetail({
      rosterFormation,
      formation,
      artilleryDestinations: [],
      display: defaultDisplay({ artillery: false }),
    })

    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(false)
    await wrapper.setProps({ display: defaultDisplay({ artillery: true }) })
    await nextTick()
    expect(wrapper.find('[data-test="formation-artillery-control"]').exists()).toBe(true)
    expect(
      wrapper.find('[data-test="formation-artillery-value"]').attributes('disabled'),
    ).toBeDefined()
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
    expect(wrapper.find('[data-test="formation-detail-steps"]').text()).toBe(
      'In play · AV 5/5 · Non-AV 4/4',
    )
    expect(
      wrapper
        .find('[data-test="formation-support-row"][data-unit-id="cca-support-only"] [data-test="formation-support-remove"]')
        .attributes('disabled'),
    ).toBeDefined()
    expect(
      wrapper
        .find('[data-test="formation-support-row"][data-unit-id="37-arm-bn"] [data-test="formation-support-remove"]')
        .attributes('disabled'),
    ).toBeUndefined()

    await wrapper
      .find('[data-test="formation-support-row"][data-unit-id="37-arm-bn"] [data-test="formation-support-remove"]')
      .trigger('click')
    expect(wrapper.emitted('toggle-support')).toEqual([['37-arm-bn']])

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
  it('uses a named component container query and keeps the step count centered in its own column', () => {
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
    expect(pips.classes()).toContain('max-w-32')
    expect(pips.classes()).toContain('@min-[240px]/unit-row:flex-1')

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
