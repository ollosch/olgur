import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import { useRuleContentRenderer } from '@/composables/useRuleContentRenderer'
import RuleContent from '@/components/RuleContent.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import ProofreadDialog from '@/components/systems/ProofreadDialog.vue'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { dialogStubs } from './helpers/dialogStubs'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { contentSource, makeMembership, makeRule } from './helpers/fakeContentSource'
import type { ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function rule(id: string, moduleId: string, number: string, overrides: Partial<Rule> = {}): Rule {
  return makeRule(id, {
    module_id: moduleId,
    number,
    title: `Rule ${number}`,
    content: '',
    ...overrides,
  })
}

const modules = [
  { id: 'core', permissions: draftReader, isCore: true, sortOrder: 0 },
  { id: 'exp', permissions: draftReader, isCore: false, sortOrder: 1 },
]

async function seed(content: { core?: Rule[]; exp?: Rule[] } = {}): Promise<void> {
  await contentSource.seedSystem({
    modules,
    config: { global_rule_numbers: false },
  })
  useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'core' }))

  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: content.core ?? [rule('core-1', 'core', '1.1')],
    index: [],
  })
  contentSource.seedDraftContent({
    moduleId: 'exp',
    rules: content.exp ?? [rule('exp-1', 'exp', 'E.1'), rule('exp-2', 'exp', 'E.2')],
    index: [],
  })
  const store = useContentStore()
  await Promise.all([
    store.fetchRules('sys1', 'core'),
    store.fetchRules('sys1', 'exp'),
    store.fetchIndexEntries('sys1', 'core'),
    store.fetchIndexEntries('sys1', 'exp'),
  ])
}

describe('useRuleContentRenderer', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    await seed()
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

  it('disables an ambiguous global reference with a clear title', async () => {
    await seed({
      core: [rule('core-1', 'core', 'A.1')],
      exp: [rule('exp-1', 'exp', 'a.1')],
    })
    await contentSource.seedSystem({
      modules,
      config: { global_rule_numbers: true },
    })
    useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'core' }))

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

  it('renders rule images using the owning System and Module slugs', async () => {
    await contentSource.seedSystem({
      id: 'sys1',
      slug: 'asl',
      modules: [
        { id: 'core', slug: 'core', permissions: draftReader, isCore: true, sortOrder: 0 },
        { id: 'chapter-k', slug: 'k', permissions: draftReader, isCore: false, sortOrder: 1 },
      ],
      config: { global_rule_numbers: false },
    })
    const { render } = useRuleContentRenderer()

    const rendered = render('{{I:B.5}}', 'chapter-k')

    expect(rendered.html).toContain('<img')
    expect(rendered.html).toContain('/api/images/asl/k/rules/B.5.png')
    expect(rendered.html).toContain('alt="B.5"')
  })

  it('renders image tokens as plain text when the owning Module context is absent', () => {
    const { render } = useRuleContentRenderer()

    const unowned = render('{{I:B.5}}')
    expect(unowned.html).not.toContain('<img')
    expect(unowned.html).not.toContain('/images/')
    expect(unowned.html).toContain('B.5')

    const unknownModule = render('{{I:B.5}}', 'missing')
    expect(unknownModule.html).not.toContain('<img')
    expect(unknownModule.html).toContain('B.5')
  })

  it('applies system config for collapsed examples and hidden images', async () => {
    await contentSource.seedSystem({
      id: 'sys1',
      slug: 'asl',
      modules: [{ id: 'core', slug: 'core', permissions: draftReader, isCore: true, sortOrder: 0 }],
      config: {
        global_rule_numbers: false,
        collapse_examples: true,
        show_images: false,
      },
    })
    const { render } = useRuleContentRenderer()

    const rendered = render('<ex>Roll 2d6</ex> {{I:B.5}}', 'core')

    expect(rendered.html).toContain('<details class="example-block">')
    expect(rendered.html).toContain('<summary class="example-label">EX:</summary>')
    expect(rendered.html).not.toContain('<img')
    expect(rendered.html).not.toContain('B.5')
  })

  it('resolves core links and displays the core module slug', async () => {
    await contentSource.seedSystem({
      modules: [
        { id: 'bcs', permissions: draftReader, isCore: true, sortOrder: 0 },
        { id: 'arracourt', permissions: draftReader, isCore: false, sortOrder: 1 },
      ],
      config: { global_rule_numbers: false },
    })
    useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'bcs' }))
    contentSource.seedDraftContent({
      moduleId: 'bcs',
      rules: [rule('bcs-1', 'bcs', '1.1')],
      index: [],
    })
    contentSource.seedDraftContent({
      moduleId: 'arracourt',
      rules: [rule('arr-1', 'arracourt', '3.1')],
      index: [],
    })
    const store = useContentStore()
    await Promise.all([store.fetchRules('sys1', 'bcs'), store.fetchRules('sys1', 'arracourt')])

    const { render } = useRuleContentRenderer()

    const rendered = render('{{L:core:1.1}}', 'arracourt')

    expect(rendered.ruleContext).toBe('arracourt')
    expect(rendered.html).toContain('data-rule-module="core"')
    expect(rendered.html).toContain('data-rule-number="1.1"')
    expect(rendered.html).toContain('data-rule-state="active"')
    expect(rendered.html).toContain('>bcs:1.1<')
  })
})

describe('RuleContent', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    await seed()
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

  it('renders rule images through the owning System and Module slugs', () => {
    const wrapper = mount(RuleContent, {
      props: { content: '{{I:battle-mat}}', moduleId: 'core' },
    })

    const image = wrapper.find('img')
    expect(image.exists()).toBe(true)
    expect(image.attributes('src')).toContain('/api/images/sys1/core/rules/battle-mat.png')
  })

  it('renders unowned rule images safely without an img element', () => {
    const wrapper = mount(RuleContent, {
      props: { content: '{{I:battle-mat}}' },
    })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('battle-mat')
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
  beforeEach(async () => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    await seed()
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [rule('core-1', 'core', '1.1', { title: 'See {{L:exp:E.1}}' })],
    })
    await useContentStore().fetchRules('sys1', 'core')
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
      ...makeMembership('sys1', { selected_module_id: 'core' }),
      config: {
        selected_module_id: 'core',
        bookmarks: [{ type: 'rule', id: 'core-1', mode: 'release', label: '1.1 Core Rule', sublabel: '1.1' }],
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
