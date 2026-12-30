import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StepBar from '@/tools/formation-manager/components/StepBar.vue'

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
