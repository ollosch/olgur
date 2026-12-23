import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DraftBadge from '@/components/systems/DraftBadge.vue'

describe('DraftBadge', () => {
  it('renders the shared Draft marker with the badge styling', () => {
    const wrapper = mount(DraftBadge)

    expect(wrapper.element.tagName).toBe('SPAN')
    expect(wrapper.text()).toBe('Draft')
    expect(wrapper.classes().sort()).toEqual(
      [
        'shrink-0',
        'rounded',
        'bg-amber-500/15',
        'px-1',
        'py-0.5',
        'text-[9px]',
        'font-semibold',
        'uppercase',
        'tracking-wide',
        'text-amber-600',
        'dark:text-amber-400',
      ].sort(),
    )
  })
})
