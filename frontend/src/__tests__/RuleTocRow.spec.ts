import { describe, it, expect } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import RuleTocRow from '@/components/systems/RuleTocRow.vue'
import { makeRule } from './helpers/fakeContentSource'
import type { Rule } from '@/types/domain'

function mountRow(rule: Rule) {
  setActivePinia(createPinia())
  return mount(RuleTocRow, {
    props: { rule },
  })
}

describe('RuleTocRow', () => {
  it('renders the Rule number and title and reports the chosen Rule', async () => {
    const rule = makeRule('r1', {
      module_id: 'core',
      number: '1.1',
      title: 'Rule 1.1',
      content: '',
    })
    const wrapper = mountRow(rule)

    expect(wrapper.find('span').text()).toBe('1.1')
    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([rule])
  })
})
