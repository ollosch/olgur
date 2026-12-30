import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StepBar from '@/tools/formation-manager/components/StepBar.vue'
import UnitStepRow from '@/tools/formation-manager/components/UnitStepRow.vue'

describe('StepBar', () => {
  it('grades healthy, reduced, critical, lost, and over-starting pips by state', () => {
    const healthy = mount(StepBar, {
      props: { steps: 4, startingSteps: 4 },
    })
    const healthyPips = healthy.findAll('[data-step-pip]')
    expect(healthyPips).toHaveLength(4)
    expect(healthyPips.map((pip) => pip.attributes('data-step-state'))).toEqual([
      'healthy',
      'healthy',
      'healthy',
      'healthy',
    ])

    const half = mount(StepBar, {
      props: { steps: 2, startingSteps: 4 },
    })
    expect(half.findAll('[data-step-pip]').map((pip) => pip.attributes('data-step-state'))).toEqual([
      'reduced',
      'reduced',
      'lost',
      'lost',
    ])

    const quarter = mount(StepBar, {
      props: { steps: 1, startingSteps: 4 },
    })
    expect(quarter.find('[data-step-pip]').attributes('data-step-state')).toBe('critical')

    const dead = mount(StepBar, {
      props: { steps: 0, startingSteps: 4 },
    })
    const deadPips = dead.findAll('[data-step-pip]')
    expect(deadPips).toHaveLength(4)
    expect(deadPips.map((pip) => pip.attributes('data-step-state'))).toEqual([
      'dead',
      'dead',
      'dead',
      'dead',
    ])

    const aboveStarting = mount(StepBar, {
      props: { steps: 5, startingSteps: 3 },
    })
    expect(
      aboveStarting.findAll('[data-step-pip]').map((pip) => pip.attributes('data-step-state')),
    ).toEqual(['healthy', 'healthy', 'healthy', 'over', 'over'])
  })

  it('caps each pip row at 20 pips', () => {
    const wrapper = mount(StepBar, {
      props: { steps: 25, startingSteps: 25 },
    })

    const rows = wrapper.findAll('[data-step-row]')
    expect(rows.map((row) => row.findAll('[data-step-pip]').length)).toEqual([20, 5])
    expect(wrapper.findAll('[data-step-pip]')).toHaveLength(25)
  })
})

describe('UnitStepRow', () => {
  it('keeps the unit name, badge slot, step pips, and count in semantic order', () => {
    const wrapper = mount(UnitStepRow, {
      props: {
        unitId: 'unit-1',
        name: 'Unit One',
        steps: 3,
        startingSteps: 4,
      },
    })

    const row = wrapper.find('[data-test="unit-step-row"]')
    expect(row.exists()).toBe(true)
    expect(row.attributes('data-unit-id')).toBe('unit-1')

    const bands = wrapper.find('[data-test="unit-step-bands"]')
    expect(bands.exists()).toBe(true)
    expect(wrapper.find('[data-test="unit-step-pips"]').attributes('aria-label')).toBe(
      '3 of 4 steps remaining',
    )

    const count = wrapper.find('[data-test="unit-step-count"]')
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

  it('puts Assigned in the same inline badge slot as Dead, with Dead first, and disables step controls at bounds', () => {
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

    const decrease = wrapper.find('[data-test="unit-step-decrease"]')
    const increase = wrapper.find('[data-test="unit-step-increase"]')
    expect(decrease.attributes('aria-label')).toBe('Remove one step from Unit One')
    expect(increase.attributes('aria-label')).toBe('Add one step to Unit One')
    expect(decrease.attributes('disabled')).toBeDefined()
    expect(increase.attributes('disabled')).toBeUndefined()
  })
})
