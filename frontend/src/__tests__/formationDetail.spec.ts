import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import FormationDetail from '@/tools/formation-manager/components/FormationDetail.vue'
import { dialogStubs } from './helpers/dialogStubs'
import {
  makeFormationRoster,
  makeFormationStateEntry,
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
  const formation = options.formation ?? makeFormationStateEntry(rosterFormation)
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

  it('resets edit mode to off on close and when the formation changes', async () => {
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    const formation = makeFormationStateEntry(rosterFormation)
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
    const nextFormation = makeFormationStateEntry(nextRosterFormation)
    await wrapper.setProps({
      rosterFormation: nextRosterFormation,
      formation: nextFormation,
      supportCandidates: supportCandidatesFor(nextRosterFormation, nextFormation),
    })
    await nextTick()

    expect(edit().attributes('aria-pressed')).toBe('false')
    expect(waitingSection().exists()).toBe(false)
  })

  it('renders compact and edit artillery modes, respects display preferences, and emits assign/unassign', async () => {
    const rosterFormation = makeFormationRoster().sides[0]!.formations[0]!
    const wrapper = mountDetail({
      rosterFormation,
      formation: makeFormationStateEntry(rosterFormation, { assignedArtilleryPoints: 2 }),
      unassignedArtilleryPoints: 5,
    })
    const compact = () => wrapper.find('[data-test="formation-artillery-compact"]')
    const control = () => wrapper.find('[data-test="formation-artillery-control"]')

    expect(compact().exists()).toBe(true)
    expect(compact().find('[data-test="formation-artillery-icon"]').exists()).toBe(true)
    expect(compact().find('[data-test="formation-artillery-total"]').text()).toBe('4')
    expect(control().exists()).toBe(false)

    await wrapper.setProps({ display: defaultDisplay({ artillery: false }) })
    await nextTick()
    expect(compact().exists()).toBe(false)
    expect(control().exists()).toBe(false)
    await wrapper.setProps({ display: defaultDisplay() })
    await nextTick()
    expect(compact().exists()).toBe(true)

    await wrapper.find('[data-test="formation-detail-edit-toggle"]').trigger('click')
    expect(compact().exists()).toBe(false)
    expect(control().exists()).toBe(true)
    expect(control().find('[data-test="formation-artillery-icon"]').exists()).toBe(true)

    const stepper = control().find('[data-test="formation-artillery-stepper"]')
    expect(stepper.findAll('button').map((button) => button.attributes('data-test'))).toEqual([
      'formation-artillery-decrease',
      'formation-artillery-increase',
    ])
    const value = () => control().find('[data-test="formation-artillery-value"]')
    expect(value().element.tagName).toBe('SPAN')
    expect(value().text()).toBe('2')
    expect(stepper.attributes('aria-label')).toBe(
      'Artillery: Intrinsic 2, Assigned 2, Total 4, Pool 5',
    )
    expect(stepper.attributes('title')).toBe(
      'Artillery: Intrinsic 2, Assigned 2, Total 4, Pool 5',
    )
    expect(control().find('[data-test="formation-artillery-summary"]').text()).toBe('+ 2 : 4')
    const intrinsic = control().find('[data-test="formation-artillery-intrinsic"]')
    expect(intrinsic.element.tagName).toBe('SPAN')
    expect(intrinsic.text()).toBe('2')
    expect(control().find('[data-test="formation-artillery-total"]').text()).toBe('4')

    await control().find('[data-test="formation-artillery-increase"]').trigger('click')
    await control().find('[data-test="formation-artillery-decrease"]').trigger('click')
    expect(wrapper.emitted('assign-artillery')).toHaveLength(1)
    expect(wrapper.emitted('unassign-artillery')).toHaveLength(1)
    await value().trigger('click')
    await nextTick()
    expect(value().text()).toBe('2')

    await wrapper.setProps({
      formation: makeFormationStateEntry(rosterFormation),
      unassignedArtilleryPoints: 0,
    })
    await nextTick()
    expect(
      control().find('[data-test="formation-artillery-increase"]').attributes('disabled'),
    ).toBeDefined()
    expect(
      control().find('[data-test="formation-artillery-decrease"]').attributes('disabled'),
    ).toBeDefined()
    expect(value().text()).toBe('0')
  })
})
