import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import RuleTocView from '@/components/systems/RuleTocView.vue'
import { makeRule } from './helpers/fakeContentSource'
import type { Rule } from '@/types/domain'

describe('RuleTocView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders one number-and-title row per child and reports the chosen child', async () => {
    const parent = makeRule('parent', { module_id: 'core', number: '1', title: 'Rule 1', content: '' })
    const first = makeRule('first', { module_id: 'core', number: '1.1', title: 'Rule 1.1', content: '', parent_id: 'parent' })
    const second = makeRule('second', { module_id: 'core', number: '1.2', title: 'Rule 1.2', content: '', parent_id: 'parent' })
    const childrenMap = new Map<string | null, Rule[]>([['parent', [first, second]]])

    const wrapper = mount(RuleTocView, { props: { rule: parent, childrenMap } })

    const rows = wrapper.findAll('button')
    expect(rows.map((row) => row.find('span').text())).toEqual(['1.1', '1.2'])
    expect(rows[0]?.text()).toContain('Rule 1.1')
    expect(wrapper.find('[data-test="badge"]').exists()).toBe(false)

    await rows[1]?.trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([second])
  })

  it('renders no rows when the Rule has no children', () => {
    const wrapper = mount(RuleTocView, {
      props: {
        rule: makeRule('parent', { module_id: 'core', number: '1', title: 'Rule 1', content: '' }),
        childrenMap: new Map(),
      },
    })

    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})
