import { describe, it, expect } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import RuleTocRow from '@/components/systems/RuleTocRow.vue'
import type { Rule } from '@/types/domain'

function makeRule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: 'r1',
    module_id: 'core',
    number: '1.1',
    title: 'Rule 1.1',
    content: '',
    sort_order: 0,
    parent_id: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

const badgeStub = {
  props: { moduleId: String, showDetails: Boolean },
  template:
    '<span data-test="badge" :data-module-id="moduleId" :data-details="String(showDetails)" />',
}

function mountRow(rule: Rule, props: { showVersionBadge?: boolean } = {}) {
  setActivePinia(createPinia())
  return mount(RuleTocRow, {
    props: { rule, ...props },
    global: { stubs: { VersionStatusBadge: badgeStub } },
  })
}

describe('RuleTocRow', () => {
  it('renders the Rule number and title and reports the chosen Rule', async () => {
    const rule = makeRule()
    const wrapper = mountRow(rule)

    expect(wrapper.find('span').text()).toBe('1.1')
    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([rule])
  })

  it('renders no badge and leaves the title at its natural width by default', () => {
    const wrapper = mountRow(makeRule())

    expect(wrapper.find('[data-test="badge"]').exists()).toBe(false)
    const title = wrapper.findAll('span')[1]!
    expect(title.classes()).not.toContain('flex-1')
    expect(title.classes()).not.toContain('min-w-0')
  })

  it('adds the release-status badge and stretches the title when asked', () => {
    const wrapper = mountRow(makeRule({ module_id: 'exp' }), { showVersionBadge: true })

    const badge = wrapper.get('[data-test="badge"]')
    expect(badge.attributes('data-module-id')).toBe('exp')
    expect(badge.attributes('data-details')).toBe('true')
    const title = wrapper.findAll('span')[1]!
    expect(title.classes()).toEqual(expect.arrayContaining(['flex-1', 'min-w-0']))
  })
})
