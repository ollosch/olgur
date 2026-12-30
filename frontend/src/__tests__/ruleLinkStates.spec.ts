import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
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

import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import RulePopupOverlay from '@/components/RulePopupOverlay.vue'
import { useInteractionStore } from '@/stores/interaction'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { useSystemStore } from '@/stores/system'
import {
  contentSource,
  makeIndexEntry,
  makeMembership,
  makeRule,
  makeSystem,
} from './helpers/fakeContentSource'
import type { IndexEntry, ModulePermissions, Rule } from '@/types/domain'

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

const modules = [
  { id: 'core', permissions: draftReader, isCore: true, sortOrder: 0 },
  { id: 'exp', permissions: draftReader, isCore: false, sortOrder: 1 },
]

function rule(id: string, moduleId: string, number: string, overrides: Partial<Rule> = {}): Rule {
  return makeRule(id, {
    module_id: moduleId,
    number,
    title: `Rule ${number}`,
    content: '',
    ...overrides,
  })
}

async function loadDraft(
  moduleId: 'core' | 'exp',
  rules: Rule[],
  index: IndexEntry[] = [],
): Promise<void> {
  contentSource.seedDraftContent({ moduleId, rules, index })
  const store = useContentStore()
  await Promise.all([
    store.fetchRules('sys1', moduleId),
    store.fetchIndexEntries('sys1', moduleId),
  ])
}

async function seed(options: { globalRuleNumbers?: boolean; tocDepth?: number } = {}) {
  await contentSource.seedSystem({
    modules,
    config: {
      global_rule_numbers: options.globalRuleNumbers ?? false,
      toc_depth: options.tocDepth ?? 3,
    },
  })
  useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'core' }))
  await loadDraft('core', [rule('core-1', 'core', '1.1')])
  await loadDraft('exp', [rule('exp-1', 'exp', 'E.1'), rule('exp-2', 'exp', 'E.2')])
}

function link(wrapper: ReturnType<typeof mount>, selector: string) {
  return wrapper.find(`a[${selector}]`)
}

describe('rendered Rule link availability', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
    await seed()
  })

  it('shows active, inactive and broken inline links differently', () => {
    const contentStore = useContentStore()
    const content = '{{L:1.1}} {{L:exp:E.1}} {{L:exp:E.2}} {{L:9.9}}'
    const displayed = rule('core-1', 'core', '1.1', { content })

    const wrapper = mount(RuleDetailChildren, {
      props: {
        rule: displayed,
        childrenMap: contentStore.childrenMap,
        depth: 0,
      },
    })

    expect(link(wrapper, 'data-rule-number="1.1"').attributes('data-rule-state')).toBe('active')

    const inactive = link(wrapper, 'data-rule-number="E.1"')
    expect(inactive.attributes('data-rule-state')).toBe('inactive')
    expect(inactive.attributes('data-rule-disabled')).toBeUndefined()

    const qualified = link(wrapper, 'data-rule-number="E.2"')
    expect(qualified.attributes('data-rule-module')).toBe('exp')
    expect(qualified.attributes('data-rule-state')).toBe('inactive')

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.attributes('data-rule-state')).toBe('unavailable')
    expect(broken.attributes('data-rule-disabled')).toBe('true')
    expect(broken.attributes('title')).toBe('Rule not available.')
  })

  it('disables an ambiguous global link from malformed existing content', async () => {
    await seed({ globalRuleNumbers: true })
    await loadDraft('core', [
      rule('core-1', 'core', 'A.1', { content: '{{L:A.1}} {{L:a.1}}' }),
    ])
    await loadDraft('exp', [rule('exp-1', 'exp', 'a.1')])
    const contentStore = useContentStore()

    const wrapper = mount(RuleDetailChildren, {
      props: {
        rule: contentStore.rulesById.get('core-1')!,
        childrenMap: contentStore.childrenMap,
        depth: 0,
      },
    })

    for (const selector of ['A.1', 'a.1']) {
      const ambiguous = link(wrapper, `data-rule-number="${selector}"`)
      expect(ambiguous.attributes('data-rule-state')).toBe('ambiguous')
      expect(ambiguous.attributes('data-rule-disabled')).toBe('true')
      expect(ambiguous.attributes('title')).toBe('Rule number is ambiguous across Modules.')
    }
  })

  it('disables reversed and orphan ranges instead of rendering navigable links', async () => {
    await loadDraft('core', [
      rule('core-1', 'core', '1.1', { sort_order: 0 }),
      rule('core-2', 'core', '1.2', { sort_order: 1, content: '{{L:1.2-1.1}} {{L:1.1-1.9}}' }),
      rule('core-orphan', 'core', '1.9', { parent_id: 'missing-parent' }),
    ])
    const contentStore = useContentStore()

    const wrapper = mount(RuleDetailChildren, {
      props: {
        rule: contentStore.rulesById.get('core-2')!,
        childrenMap: contentStore.childrenMap,
        depth: 0,
      },
    })

    for (const selector of ['1.2-1.1', '1.1-1.9']) {
      const range = link(wrapper, `data-rule-range="${selector}"`)
      expect(range.exists()).toBe(true)
      expect(range.attributes('data-rule-state')).toBe('unavailable')
      expect(range.attributes('data-rule-disabled')).toBe('true')
    }
    expect(contentStore.resolveRuleRange('1.2-1.1', { moduleId: 'core' })).toBeNull()
    expect(contentStore.resolveRuleRange('1.1-1.9', { moduleId: 'core' })).toBeNull()
    expect(contentStore.ruleReferenceState('1.2-1.1', { moduleId: 'core' })).toBe('unavailable')
  })

  it('resolves a bare local-number link in the module that owns the content', () => {
    const contentStore = useContentStore()
    const displayed = rule('exp-1', 'exp', 'E.1', {
      content: '{{L:E.2}}',
    })

    const wrapper = mount(RuleDetailChildren, {
      props: {
        rule: displayed,
        childrenMap: contentStore.childrenMap,
        depth: 0,
      },
    })

    const sourceModuleLink = link(wrapper, 'data-rule-number="E.2"')
    expect(sourceModuleLink.attributes('data-rule-module')).toBeUndefined()
    expect(sourceModuleLink.attributes('data-rule-state')).toBe('inactive')

    const coreRule = rule('core-1', 'core', '1.1', { content: '{{L:E.2}}' })
    const coreWrapper = mount(RuleDetailChildren, {
      props: {
        rule: coreRule,
        childrenMap: contentStore.childrenMap,
        depth: 0,
      },
    })

    expect(link(coreWrapper, 'data-rule-number="E.2"').attributes('data-rule-state')).toBe(
      'unavailable',
    )
  })

  it('opens an inactive rule with its children without changing selection', async () => {
    const contentStore = useContentStore()
    useSystemStore().currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, toc_depth: 0, global_rule_numbers: true },
    }
    await loadDraft('exp', [
      rule('exp-root', 'exp', 'E', {
        title: 'Root Chapter',
        content: 'Root content',
        sort_order: 0,
      }),
      rule('exp-parent', 'exp', 'E.1', {
        title: 'Parent Rule',
        content: 'Parent content',
        parent_id: 'exp-root',
        sort_order: 0,
      }),
      rule('exp-child', 'exp', 'E.1.1', {
        title: 'Child Rule',
        parent_id: 'exp-parent',
        sort_order: 0,
      }),
    ])

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: { template: '<div />' },
        },
        {
          path: '/systems/:systemId/rule/:ruleId',
          name: 'system-rule',
          component: RuleDetailView,
        },
      ],
    })
    await router.push('/systems/sys1/rule/exp-parent')
    await router.isReady()

    const wrapper = mount(RuleDetailView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Parent Rule')
    expect(wrapper.text()).toContain('Child Rule')
    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
  })

  it('renders a supported range from an inactive module without changing selection', async () => {
    const contentStore = useContentStore()
    useSystemStore().currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, toc_depth: 0, global_rule_numbers: true },
    }
    await loadDraft('exp', [
      rule('exp-1', 'exp', 'E.1', { title: 'First Rule', sort_order: 0 }),
      rule('exp-2', 'exp', 'E.2', { title: 'Second Rule', sort_order: 1 }),
      rule('exp-3', 'exp', 'E.3', { title: 'Third Rule', sort_order: 2 }),
    ])

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'home', component: { template: '<div />' } },
        {
          path: '/systems/:systemId',
          name: 'system',
          component: { template: '<div />' },
        },
        {
          path: '/systems/:systemId/rule/:ruleId',
          name: 'system-rule',
          component: RuleDetailView,
        },
      ],
    })
    await router.push('/systems/sys1/rule/exp-1?to=exp-3')
    await router.isReady()

    const wrapper = mount(RuleDetailView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('First Rule')
    expect(wrapper.text()).toContain('Second Rule')
    expect(wrapper.text()).toContain('Third Rule')
    expect(wrapper.text()).toContain('3 rules')
    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
  })

  it('shows inactive and disabled links inside a Rule popup', async () => {
    const interactionStore = useInteractionStore()
    const displayed = rule('core-1', 'core', '1.1', {
      title: 'Popup Rule',
      content: '{{L:exp:E.1}} {{L:9.9}}',
    })
    interactionStore.popupState = {
      visible: true,
      content: { type: 'rule', rule: displayed },
      x: 0,
      y: 0,
      above: false,
    }
    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    interactionStore.registerNavigation({ navigateRule, navigateRange })

    const wrapper = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const inactive = link(wrapper, 'data-rule-number="E.1"')
    expect(inactive.attributes('data-rule-state')).toBe('inactive')

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.attributes('data-rule-disabled')).toBe('true')

    await inactive.trigger('click')
    expect(navigateRule).toHaveBeenCalledWith(expect.objectContaining({ id: 'exp-1' }))
    expect(navigateRange).not.toHaveBeenCalled()

    navigateRule.mockClear()
    interactionStore.popupState = {
      visible: true,
      content: { type: 'rule', rule: displayed },
      x: 0,
      y: 0,
      above: false,
    }
    await flushPromises()

    await link(wrapper, 'data-rule-number="9.9"').trigger('click')
    expect(navigateRule).not.toHaveBeenCalled()
    expect(navigateRange).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
    expect(wrapper.text()).toContain('Rule unavailable.')
  })

  it('renders a typed unavailable message in the existing positioned popup surface', async () => {
    const interactionStore = useInteractionStore()
    interactionStore.popupState = {
      visible: true,
      content: { type: 'message', message: 'Target unavailable.' },
      x: 42,
      y: 84,
      above: false,
    }

    const wrapper = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const overlay = wrapper.find('[data-popup-overlay]')
    expect(overlay.exists()).toBe(true)
    expect(overlay.text()).toBe('Target unavailable.')
    expect((overlay.element as HTMLElement).style.left).toBe('42px')
    expect((overlay.element as HTMLElement).style.top).toBe('84px')
  })

  it('navigates a range link inside a Rule popup through both endpoints', async () => {
    const interactionStore = useInteractionStore()
    const displayed = rule('core-1', 'core', '1.1', {
      title: 'Range Rule',
      content: '{{L:1.1-1.2}}',
    })
    await loadDraft('core', [displayed, rule('core-2', 'core', '1.2')])
    interactionStore.popupState = {
      visible: true,
      content: { type: 'rule', rule: displayed },
      x: 0,
      y: 0,
      above: false,
    }
    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    interactionStore.registerNavigation({ navigateRule, navigateRange })

    const wrapper = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const range = link(wrapper, 'data-rule-range="1.1-1.2"')
    expect(range.attributes('data-rule-state')).toBe('active')

    await range.trigger('click')

    expect(navigateRange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'core-1' }),
      expect.objectContaining({ id: 'core-2' }),
    )
    expect(navigateRule).not.toHaveBeenCalled()
  })

  it('renders an Index entry whose only content is a broken reference', () => {
    const entry = makeIndexEntry('idx-broken', {
      module_id: 'core',
      term: 'Damaged',
      definition: '',
      relations: { rule_refs: ['9.9'] },
    })

    const wrapper = mount(IndexEntryResult, { props: { entry } })

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.exists()).toBe(true)
    expect(broken.attributes('data-rule-disabled')).toBe('true')
  })

  it('keeps Index Rule references in their source Module and disables broken ones', () => {
    const entry = makeIndexEntry('idx-exp', {
      module_id: 'exp',
      term: 'Arracourt',
      definition: 'An expansion entry.',
      relations: { rule_refs: ['E.1', '9.9'] },
    })

    const wrapper = mount(IndexEntryResult, { props: { entry } })

    const local = link(wrapper, 'data-rule-number="E.1"')
    expect(local.element.closest('[data-rule-context]')?.getAttribute('data-rule-context')).toBe(
      'exp',
    )
    expect(local.attributes('data-rule-state')).toBe('inactive')

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.element.closest('[data-rule-context]')?.getAttribute('data-rule-context')).toBe(
      'exp',
    )
    expect(broken.attributes('data-rule-disabled')).toBe('true')
  })

  it('shows separate Index entries with Module labels when terms match', async () => {
    await contentSource.seedSystem({
      modules: [
        { ...modules[0]!, name: 'Core Rules' },
        { ...modules[1]!, name: 'Arracourt' },
      ],
      config: { global_rule_numbers: false },
    })
    useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'exp' }))
    contentSource.seedDraftContent({
      moduleId: 'core',
      index: [makeIndexEntry('idx-core-fire', { module_id: 'core', term: 'Fire', definition: 'Core fire.' })],
    })
    contentSource.seedDraftContent({
      moduleId: 'exp',
      index: [
        makeIndexEntry('idx-exp-fire', {
          module_id: 'exp',
          term: 'Fire',
          definition: 'Arracourt fire.',
        }),
      ],
    })
    await useContentStore().fetchIndexEntries('sys1', 'core')
    await useContentStore().fetchIndexEntries('sys1', 'exp')

    const wrapper = mount(IndexTab)
    const fireButton = wrapper.findAll('button').find((button) => button.text() === 'F')
    expect(fireButton).toBeDefined()
    await fireButton!.trigger('click')

    const results = wrapper.findAllComponents(IndexEntryResult)
    expect(results).toHaveLength(2)
    expect(wrapper.text()).toContain('Core Rules')
    expect(wrapper.text()).toContain('Arracourt')
    expect(wrapper.text()).toContain('Core fire.')
    expect(wrapper.text()).toContain('Arracourt fire.')
  })

  it('renders module-labelled acronym definitions with local clickable and disabled links', async () => {
    await contentSource.seedSystem({
      modules: [
        { ...modules[0]!, name: 'Core Rules' },
        { ...modules[1]!, name: 'Arracourt' },
      ],
      config: { global_rule_numbers: false },
    })
    useMembershipStore().setMembership('sys1', makeMembership('sys1', { selected_module_id: 'exp' }))
    await loadDraft('core', [rule('core-1', 'core', '1.1')])
    await loadDraft('exp', [rule('exp-1', 'exp', '1.1')])

    const interactionStore = useInteractionStore()
    interactionStore.popupState = {
      visible: true,
      content: {
        type: 'acronym',
        entries: [
          makeIndexEntry('idx-core-fire', {
            module_id: 'core',
            term: 'Fire',
            definition: 'Core fire. See {{L:1.1}} and {{L:9.9}}.',
          }),
          makeIndexEntry('idx-exp-fire', {
            module_id: 'exp',
            term: 'Fire',
            definition: 'Arracourt fire. See {{L:1.1}} and {{L:9.9}}.',
          }),
        ],
      },
      x: 0,
      y: 0,
      above: false,
    }

    const wrapper = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Core fire.')
    expect(wrapper.text()).toContain('Arracourt fire.')
    expect(wrapper.text()).toContain('Core Rules')
    expect(wrapper.text()).toContain('Arracourt')
    expect(wrapper.text()).not.toContain('{{L:')

    const localLinks = wrapper.findAll('a[data-rule-number="1.1"]')
    expect(localLinks).toHaveLength(2)

    const coreLink = localLinks.find(
      (anchor) =>
        anchor.element.closest('[data-rule-context]')?.getAttribute('data-rule-context') === 'core',
    )!
    const expLink = localLinks.find(
      (anchor) =>
        anchor.element.closest('[data-rule-context]')?.getAttribute('data-rule-context') === 'exp',
    )!
    expect(coreLink.attributes('data-rule-state')).toBe('active')
    expect(expLink.attributes('data-rule-state')).toBe('active')

    const brokenLinks = wrapper.findAll('a[data-rule-number="9.9"]')
    expect(brokenLinks).toHaveLength(2)
    for (const broken of brokenLinks) {
      expect(broken.attributes('data-rule-disabled')).toBe('true')
    }

    const navigateRule = vi.fn()
    const navigateRange = vi.fn()
    interactionStore.registerNavigation({ navigateRule, navigateRange })
    await coreLink.trigger('click')
    expect(navigateRule).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'core-1' }))
    await expLink.trigger('click')
    expect(navigateRule).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'exp-1' }))

    navigateRule.mockClear()
    await brokenLinks[0]!.trigger('click')
    expect(navigateRule).not.toHaveBeenCalled()
    expect(navigateRange).not.toHaveBeenCalled()
    expect(interactionStore.popupState.content).toEqual({
      type: 'message',
      message: 'Rule unavailable.',
    })
    expect(wrapper.text()).toContain('Rule unavailable.')
  })

  it('renders the same reader-facing label for a qualified Rule reference in Index results and the acronym popup', async () => {
    const entry = makeIndexEntry('idx-ref', {
      module_id: 'core',
      term: 'Fire',
      definition: 'Fire.',
      relations: { rule_refs: ['exp:E.1'] },
    })

    const indexWrapper = mount(IndexEntryResult, { props: { entry } })
    const indexLink = indexWrapper.find('a[data-rule-number="E.1"]')
    expect(indexLink.exists()).toBe(true)
    expect(indexLink.text()).toBe('E.1')
    expect(indexLink.attributes('data-rule-module')).toBe('exp')

    const interactionStore = useInteractionStore()
    interactionStore.popupState = {
      visible: true,
      content: { type: 'acronym', entries: [entry] },
      x: 0,
      y: 0,
      above: false,
    }

    const popup = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const popupLink = popup.find('a[data-rule-number="E.1"]')
    expect(popupLink.exists()).toBe(true)
    expect(popupLink.text()).toBe('E.1')
    expect(popupLink.attributes('data-rule-module')).toBe('exp')
  })

  it('keeps an inactive Index rule reference clickable and disables a broken one', () => {
    const entry = makeIndexEntry('idx1', {
      module_id: 'core',
      term: 'Term',
      definition: 'See {{L:exp:E.1}} and {{L:9.9}}.',
      relations: { rule_refs: ['exp:E.1', '9.9'] },
    })

    const wrapper = mount(IndexEntryResult, {
      props: { entry },
    })

    const inactive = link(wrapper, 'data-rule-number="E.1"')
    expect(inactive.attributes('data-rule-state')).toBe('inactive')
    expect(inactive.attributes('data-rule-disabled')).toBeUndefined()

    const broken = wrapper.findAll('a[data-rule-number="9.9"]')
    expect(broken.length).toBeGreaterThan(0)
    expect(broken.every((a) => a.attributes('data-rule-disabled') === 'true')).toBe(true)
  })
})
