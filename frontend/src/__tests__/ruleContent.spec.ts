import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useRuleContentRenderer } from '@/composables/useRuleContentRenderer'
import RuleContent from '@/components/RuleContent.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import ProofreadDialog from '@/components/systems/ProofreadDialog.vue'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { dialogStubs } from './helpers/dialogStubs'
import { useMembershipStore } from '@/stores/membership'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import type { Membership, Module, Rule, System } from '@/types/domain'

function makeSystem(): System {
  return {
    id: 'sys1',
    slug: 'sys1',
    name: 'System',
    description: null,
    config: {
      global_rule_numbers: false,
      sort_rules_by: 'number',
      toc_depth: 3,
      proofread_threshold: 3,
      cover_image: null,
    },
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string, isCore: boolean): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: isCore ? 0 : 1,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': true,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(
  id: string,
  moduleId: string,
  number: string,
  overrides: Partial<Rule> = {},
): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title: `Rule ${number}`,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeMembership(): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { selected_module_id: 'core' },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function seed(): void {
  const systemStore = useSystemStore()
  const membershipStore = useMembershipStore()
  const contentStore = useContentStore()

  systemStore.currentSystem = makeSystem()
  systemStore.modulesBySystem['sys1'] = [makeModule('core', true), makeModule('exp', false)]
  membershipStore.setMembership('sys1', makeMembership())
  contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', '1.1')]
  contentStore.rulesByModule['exp'] = [
    makeRule('exp-1', 'exp', 'E.1'),
    makeRule('exp-2', 'exp', 'E.2'),
  ]
  contentStore.indexEntriesByModule['core'] = []
  contentStore.indexEntriesByModule['exp'] = []
}

describe('useRuleContentRenderer', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useOnline().online.value = true
    seed()
  })

  it('returns sanitized HTML together with the owning Module context', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:1.1}}', 'core')

    expect(rendered.ruleContext).toBe('core')
    expect(rendered.html).toContain('data-rule-number="1.1"')
    expect(rendered.html).toContain('data-rule-state="active"')
  })

  it('classifies an inactive link and keeps it interactive', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:E.1}}', 'exp')

    expect(rendered.html).toContain('data-rule-state="inactive"')
    expect(rendered.html).not.toContain('data-rule-disabled')
  })

  it('classifies a module-qualified link from another Module', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:exp:E.2}}', 'core')

    expect(rendered.html).toContain('data-rule-module="exp"')
    expect(rendered.html).toContain('data-rule-state="inactive"')
  })

  it('disables an unavailable link and explains why', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:9.9}}', 'core')

    expect(rendered.html).toContain('data-rule-state="unavailable"')
    expect(rendered.html).toContain('data-rule-disabled="true"')
    expect(rendered.html).toContain('title="Rule not available."')
  })

  it('keeps a load failure distinct from a broken link', () => {
    useContentStore().manifestLoadFailed = true
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:9.9}}', 'core')

    expect(rendered.html).toContain('data-rule-state="error"')
    expect(rendered.html).toContain('data-rule-disabled="true"')
    expect(rendered.html).toContain('title="Content failed to load."')
  })

  it('disables an ambiguous global reference with a clear title', () => {
    const systemStore = useSystemStore()
    const contentStore = useContentStore()
    systemStore.currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, global_rule_numbers: true },
    }
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', 'A.1')]
    contentStore.rulesByModule['exp'] = [makeRule('exp-1', 'exp', 'a.1')]

    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:A.1}}', 'core')

    expect(rendered.html).toContain('data-rule-state="ambiguous"')
    expect(rendered.html).toContain('data-rule-disabled="true"')
    expect(rendered.html).toContain('title="Rule number is ambiguous across Modules."')
  })

  it('renders plain Markdown without a Module context', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('This is **bold**.')

    expect(rendered.ruleContext).toBeNull()
    expect(rendered.html).toContain('<strong>bold</strong>')
    expect(rendered.html).not.toContain('data-rule-context')
  })

  it('resolves a Module-less Rule link without inventing a Module context', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:1.1}}')

    expect(rendered.ruleContext).toBeNull()
    expect(rendered.html).toContain('data-rule-state="unavailable"')
    expect(rendered.html).not.toContain('data-rule-context')
  })

  it('keeps the strict Markdown and sanitizer guarantees', () => {
    const { render } = useRuleContentRenderer()

    const rendered = render('<script>alert(1)</script> <img src="x" onerror="alert(1)">', 'core')

    expect(rendered.html).not.toContain('<script')
    expect(rendered.html).not.toContain('<img')
    expect(rendered.html).toContain('&lt;script&gt;')
  })
})

describe('RuleContent', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useOnline().online.value = true
    seed()
  })

  it('binds the resolved Module context on the rendered container', () => {
    const wrapper = mount(RuleContent, {
      props: { content: '{{L:1.1}}', moduleId: 'core' },
    })

    expect(wrapper.attributes('data-rule-context')).toBe('core')
    expect(wrapper.find('a[data-rule-number="1.1"]').attributes('data-rule-state')).toBe('active')
  })

  it('omits the context attribute for content without a Module', () => {
    const wrapper = mount(RuleContent, {
      props: { content: 'Plain **label**' },
    })

    expect(wrapper.attributes('data-rule-context')).toBeUndefined()
    expect(wrapper.html()).toContain('<strong>label</strong>')
  })

  it('renders block Markdown in a block root element', () => {
    const wrapper = mount(RuleContent, {
      props: { content: '## Heading', block: true, as: 'div', moduleId: 'core' },
    })

    expect(wrapper.element.tagName).toBe('DIV')
    expect(wrapper.html()).toContain('<h2>Heading</h2>')
  })
})

describe('Rule-link surfaces', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useOnline().online.value = true
    seed()
    useContentStore().rulesByModule['core'] = [
      makeRule('core-1', 'core', '1.1', { title: 'See {{L:exp:E.1}}' }),
    ]
  })

  async function makeRouter() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId/rule/:ruleId',
          name: 'system-rule',
          component: { template: '<div />' },
        },
      ],
    })
    await router.push('/systems/sys1/rule/core-1')
    await router.isReady()
    return router
  }

  function expectCoreContextLink(wrapper: ReturnType<typeof mount>): void {
    const link = wrapper.find('a[data-rule-number="E.1"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('data-rule-state')).toBe('inactive')
    expect(link.element.closest('[data-rule-context]')?.getAttribute('data-rule-context')).toBe(
      'core',
    )
  }

  it('renders a history title in the Module that owns the Rule', async () => {
    useHistoryStore().record({
      type: 'rule',
      id: 'core-1',
      systemId: 'sys1',
      mode: 'release',
      title: 'See {{L:exp:E.1}}',
      number: '1.1',
    })

    const wrapper = mount(HistoryTab, { global: { plugins: [await makeRouter()] } })

    expect(wrapper.text()).toContain('See')
    expectCoreContextLink(wrapper)
  })

  it('renders a bookmark title in the Module that owns the Rule', async () => {
    useMembershipStore().setMembership('sys1', {
      ...makeMembership(),
      config: {
        selected_module_id: 'core',
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release' }],
      },
    })

    const wrapper = mount(BookmarksTab, { global: { plugins: [await makeRouter()] } })

    expect(wrapper.text()).toContain('See')
    expectCoreContextLink(wrapper)
  })

  it('renders a proofreading label in the Module that owns the entry', async () => {
    const wrapper = mount(ProofreadDialog, {
      props: { open: true },
      global: { plugins: [await makeRouter()], stubs: dialogStubs() },
    })

    expect(wrapper.text()).toContain('See')
    expectCoreContextLink(wrapper)
  })
})
