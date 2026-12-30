import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StepBar from '@/tools/formation-manager/components/StepBar.vue'

describe('StepBar', () => {
  it('uses fixed green for healthy pips above 50% while preserving ratio grading and muted lost pips', () => {
    const healthy = mount(StepBar, {
      props: { steps: 4, startingSteps: 4 },
    })
    const healthyPips = healthy.findAll('[data-step-pip]')
    expect(healthyPips).toHaveLength(4)
    for (const pip of healthyPips) {
      expect(pip.classes()).toContain('bg-emerald-500')
      expect(pip.classes()).not.toContain('bg-primary')
    }

    const half = mount(StepBar, {
      props: { steps: 2, startingSteps: 4 },
    })
    expect(half.findAll('[data-step-pip]').map((pip) => pip.classes())).toEqual([
      expect.arrayContaining(['bg-amber-500']),
      expect.arrayContaining(['bg-amber-500']),
      expect.arrayContaining(['bg-muted-foreground/15']),
      expect.arrayContaining(['bg-muted-foreground/15']),
    ])
    for (const lostPip of half.findAll('[data-step-pip]').slice(2)) {
      expect(lostPip.classes()).not.toContain('bg-emerald-500')
    }

    const quarter = mount(StepBar, {
      props: { steps: 1, startingSteps: 4 },
    })
    expect(quarter.find('[data-step-pip]').classes()).toContain('bg-red-500')

    const dead = mount(StepBar, {
      props: { steps: 0, startingSteps: 4 },
    })
    const deadPips = dead.findAll('[data-step-pip]')
    expect(deadPips).toHaveLength(4)
    for (const pip of deadPips) {
      expect(pip.classes()).toContain('bg-red-500/60')
    }

    const aboveStarting = mount(StepBar, {
      props: { steps: 5, startingSteps: 3 },
    })
    expect(aboveStarting.findAll('[data-step-pip]').map((pip) => pip.classes())).toEqual([
      expect.arrayContaining(['bg-emerald-500']),
      expect.arrayContaining(['bg-emerald-500']),
      expect.arrayContaining(['bg-emerald-500']),
      expect.arrayContaining(['bg-amber-400']),
      expect.arrayContaining(['bg-amber-400']),
    ])
  })

  it('stretches each pip row across the available width with flex pips and keeps the 20-pip row cap', () => {
    const wrapper = mount(StepBar, {
      props: { steps: 25, startingSteps: 25 },
    })

    expect(wrapper.classes()).toContain('w-full')
    expect(wrapper.classes()).toContain('flex-col')
    expect(wrapper.classes()).toContain('gap-[2px]')

    const rows = wrapper.findAll('[data-step-row]')
    expect(rows.map((row) => row.findAll('[data-step-pip]').length)).toEqual([20, 5])
    for (const row of rows) {
      expect(row.classes()).toContain('flex')
      expect(row.classes()).toContain('w-full')
      expect(row.classes()).toContain('gap-[2px]')
    }

    for (const pip of wrapper.findAll('[data-step-pip]')) {
      expect(pip.classes()).toContain('flex-1')
      expect(pip.classes()).toContain('min-w-0')
      expect(pip.classes()).not.toContain('w-1')
      expect(pip.classes()).not.toContain('shrink-0')
    }
  })
})
