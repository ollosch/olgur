import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DraftBadge from '@/components/systems/DraftBadge.vue'

describe('DraftBadge', () => {
  it('renders the shared Draft marker', () => {
    const wrapper = mount(DraftBadge)

    expect(wrapper.text()).toBe('Draft')
  })
})
