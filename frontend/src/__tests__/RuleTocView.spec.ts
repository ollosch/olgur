import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import RuleTocView from '@/components/systems/RuleTocView.vue'
import type { Rule } from '@/types/domain'

function makeRule(id: string, number: string, parentId: string | null = null): Rule {
  return {
    id,
    module_id: 'core',
    number,
    title: `Rule ${number}`,
    content: '',
    sort_order: 0,
    parent_id: parentId,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

describe('RuleTocView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders one number-and-title row per child and reports the chosen child', async () => {
    const parent = makeRule('parent', '1')
    const first = makeRule('first', '1.1', 'parent')
    const second = makeRule('second', '1.2', 'parent')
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
      props: { rule: makeRule('parent', '1'), childrenMap: new Map() },
    })

    expect(wrapper.findAll('button')).toHaveLength(0)
  })
})
