import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: vi.fn(),
    loading: ref(false),
  })),
}))

import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import RulePopupOverlay from '@/components/RulePopupOverlay.vue'
import UnitDetailCard from '@/components/layout/UnitDetailCard.vue'
import TableBrowserModal from '@/components/game-data/TableBrowserModal.vue'
import { useInteractionStore } from '@/stores/interaction'
import { useGameDataModalStore } from '@/stores/gameDataModal'
import { useRuleDelegation } from '@/composables/useRuleDelegation'
import { dialogStubs } from './helpers/dialogStubs'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import { useSystemStore } from '@/stores/system'
import type { GameDatum, IndexEntry, Membership, Module, Rule, System } from '@/types/domain'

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
      'content.view_live': true,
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

function seed() {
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

function link(wrapper: ReturnType<typeof shallowMount>, selector: string) {
  return wrapper.find(`a[${selector}]`)
}

describe('rendered Rule link availability', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useOnline().online.value = true
    seed()
  })

  it('shows active, inactive and broken inline links differently', () => {
    const contentStore = useContentStore()
    const rule = makeRule('core-1', 'core', '1.1', {
      content: '{{L:1.1}} {{L:exp:E.1}} {{L:exp:E.2}} {{L:9.9}}',
    })

    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule,
        childrenMap: contentStore.childrenMap,
        depth: 0,
        tocDepth: 3,
        canEdit: false,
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

  it('disables an ambiguous global link from malformed existing content', () => {
    const contentStore = useContentStore()
    const systemStore = useSystemStore()
    systemStore.currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, global_rule_numbers: true },
    }
    contentStore.rulesByModule['core'] = [
      makeRule('core-1', 'core', 'A.1', { content: '{{L:A.1}} {{L:a.1}}' }),
    ]
    contentStore.rulesByModule['exp'] = [makeRule('exp-1', 'exp', 'a.1')]

    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule: contentStore.rulesById.get('core-1')!,
        childrenMap: contentStore.childrenMap,
        depth: 0,
        tocDepth: 3,
        canEdit: false,
      },
    })

    for (const selector of ['A.1', 'a.1']) {
      const ambiguous = link(wrapper, `data-rule-number="${selector}"`)
      expect(ambiguous.attributes('data-rule-state')).toBe('ambiguous')
      expect(ambiguous.attributes('data-rule-disabled')).toBe('true')
      expect(ambiguous.attributes('title')).toBe('Rule number is ambiguous across Modules.')
    }
  })

  it('resolves a bare local-number link in the module that owns the content', () => {
    const contentStore = useContentStore()
    const rule = makeRule('exp-1', 'exp', 'E.1', {
      content: '{{L:E.2}}',
    })

    const wrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule,
        childrenMap: contentStore.childrenMap,
        depth: 0,
        tocDepth: 3,
        canEdit: false,
      },
    })

    const sourceModuleLink = link(wrapper, 'data-rule-number="E.2"')
    expect(sourceModuleLink.attributes('data-rule-module')).toBeUndefined()
    expect(sourceModuleLink.attributes('data-rule-state')).toBe('inactive')

    const coreRule = makeRule('core-1', 'core', '1.1', { content: '{{L:E.2}}' })
    const coreWrapper = shallowMount(RuleDetailChildren, {
      props: {
        rule: coreRule,
        childrenMap: contentStore.childrenMap,
        depth: 0,
        tocDepth: 3,
        canEdit: false,
      },
    })

    expect(link(coreWrapper, 'data-rule-number="E.2"').attributes('data-rule-state')).toBe(
      'unavailable',
    )
  })

  it('opens an inactive rule with its children without changing selection', async () => {
    const contentStore = useContentStore()
    const systemStore = useSystemStore()
    systemStore.currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, toc_depth: 0, global_rule_numbers: true },
    }
    contentStore.rulesByModule['exp'] = [
      makeRule('exp-parent', 'exp', 'E.1', {
        title: 'Parent Rule',
        content: 'Parent content',
        sort_order: 0,
      }),
      makeRule('exp-child', 'exp', 'E.1.1', {
        title: 'Child Rule',
        parent_id: 'exp-parent',
        sort_order: 0,
      }),
    ]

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
    const systemStore = useSystemStore()
    systemStore.currentSystem = {
      ...makeSystem(),
      config: { ...makeSystem().config!, toc_depth: 0, global_rule_numbers: true },
    }
    contentStore.rulesByModule['exp'] = [
      makeRule('exp-1', 'exp', 'E.1', { title: 'First Rule', sort_order: 0 }),
      makeRule('exp-2', 'exp', 'E.2', { title: 'Second Rule', sort_order: 1 }),
      makeRule('exp-3', 'exp', 'E.3', { title: 'Third Rule', sort_order: 2 }),
    ]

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
    const rule = makeRule('core-1', 'core', '1.1', {
      title: 'Popup Rule',
      content: '{{L:exp:E.1}} {{L:9.9}}',
    })
    interactionStore.popupState = {
      visible: true,
      content: { type: 'rule', rule },
      x: 0,
      y: 0,
      above: false,
    }
    const navigate = vi.spyOn(interactionStore, 'navigateToNumber')

    const wrapper = mount(RulePopupOverlay, {
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const inactive = link(wrapper, 'data-rule-number="E.1"')
    expect(inactive.attributes('data-rule-state')).toBe('inactive')

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.attributes('data-rule-disabled')).toBe('true')

    await broken.trigger('click')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('renders an Index entry whose only content is a broken reference', () => {
    const entry: IndexEntry = {
      id: 'idx-broken',
      module_id: 'core',
      parent_id: null,
      term: 'Damaged',
      definition: '',
      notes: null,
      relations: { rule_refs: ['9.9'] },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }

    const wrapper = shallowMount(IndexEntryResult, { props: { entry } })

    const broken = link(wrapper, 'data-rule-number="9.9"')
    expect(broken.exists()).toBe(true)
    expect(broken.attributes('data-rule-disabled')).toBe('true')
  })

  it('keeps Index Rule references in their source Module and disables broken ones', () => {
    const entry: IndexEntry = {
      id: 'idx-exp',
      module_id: 'exp',
      parent_id: null,
      term: 'Arracourt',
      definition: 'An expansion entry.',
      notes: null,
      relations: { rule_refs: ['E.1', '9.9'] },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }

    const wrapper = shallowMount(IndexEntryResult, { props: { entry } })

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
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()
    systemStore.modulesBySystem['sys1'] = [
      { ...makeModule('core', true), name: 'Core Rules' },
      { ...makeModule('exp', false), name: 'Arracourt' },
    ]
    membershipStore.setMembership('sys1', {
      ...makeMembership(),
      config: { selected_module_id: 'exp' },
    })
    contentStore.indexEntriesByModule['core'] = [
      {
        id: 'idx-core-fire',
        module_id: 'core',
        parent_id: null,
        term: 'Fire',
        definition: 'Core fire.',
        notes: null,
        relations: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
    ]
    contentStore.indexEntriesByModule['exp'] = [
      {
        id: 'idx-exp-fire',
        module_id: 'exp',
        parent_id: null,
        term: 'Fire',
        definition: 'Arracourt fire.',
        notes: null,
        relations: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
    ]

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
    const systemStore = useSystemStore()
    const membershipStore = useMembershipStore()
    const contentStore = useContentStore()
    const interactionStore = useInteractionStore()
    systemStore.modulesBySystem['sys1'] = [
      { ...makeModule('core', true), name: 'Core Rules' },
      { ...makeModule('exp', false), name: 'Arracourt' },
    ]
    membershipStore.setMembership('sys1', {
      ...makeMembership(),
      config: { selected_module_id: 'exp' },
    })
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core', '1.1')]
    contentStore.rulesByModule['exp'] = [makeRule('exp-1', 'exp', '1.1')]

    interactionStore.popupState = {
      visible: true,
      content: {
        type: 'acronym',
        entries: [
          {
            id: 'idx-core-fire',
            module_id: 'core',
            parent_id: null,
            term: 'Fire',
            definition: 'Core fire. See {{L:1.1}} and {{L:9.9}}.',
            notes: null,
            relations: null,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-01T00:00:00Z',
          },
          {
            id: 'idx-exp-fire',
            module_id: 'exp',
            parent_id: null,
            term: 'Fire',
            definition: 'Arracourt fire. See {{L:1.1}} and {{L:9.9}}.',
            notes: null,
            relations: null,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-01T00:00:00Z',
          },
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

    const navigate = vi.spyOn(interactionStore, 'navigateToNumber')
    await coreLink.trigger('click')
    expect(navigate).toHaveBeenLastCalledWith('1.1', { moduleId: 'core' })
    await expLink.trigger('click')
    expect(navigate).toHaveBeenLastCalledWith('1.1', { moduleId: 'exp' })

    navigate.mockClear()
    await brokenLinks[0]!.trigger('click')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('uses the source Module and availability state in table content', () => {
    const contentStore = useContentStore()
    const unitTable: GameDatum = {
      id: 'table-1',
      module_id: 'core',
      type: 'table',
      slug: 'table-1',
      name: 'Table One',
      content: {
        kind: 'attribute_table',
        columns: [{ id: 'c1', label: 'Column', tags: [] }],
        rows: [
          {
            id: 'r1',
            label: 'Row',
            tags: [],
            cells: { c1: { value: 'See {{L:exp:E.1}} and {{L:9.9}}' } },
          },
        ],
      },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    contentStore.gameDataByModule['core'] = [unitTable]
    useGameDataModalStore().selectTable('table-1')

    const wrapper = mount(TableBrowserModal, {
      global: { stubs: dialogStubs() },
    })

    expect(link(wrapper, 'data-rule-number="E.1"').attributes('data-rule-state')).toBe('inactive')
    expect(link(wrapper, 'data-rule-number="9.9"').attributes('data-rule-disabled')).toBe('true')
  })

  it('uses the unit Module and availability state in unit notes', () => {
    const unit: GameDatum = {
      id: 'unit-1',
      module_id: 'core',
      type: 'ordnance',
      slug: 'unit-1',
      name: 'Unit One',
      content: { note: 'See {{L:exp:E.1}}' },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }

    const wrapper = mount(UnitDetailCard, { props: { unit } })

    expect(link(wrapper, 'data-rule-number="E.1"').attributes('data-rule-state')).toBe('inactive')
  })

  it('opens and hovers a bare unit note link through real DOM delegation', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const contentStore = useContentStore()
    const interactionStore = useInteractionStore()
    const onSelect = vi.fn()
    const unit: GameDatum = {
      id: 'unit-1',
      module_id: 'core',
      type: 'ordnance',
      slug: 'unit-1',
      name: 'Unit One',
      content: { note: 'See {{L:1.1}}' },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
    const Host = defineComponent({
      setup() {
        useRuleDelegation(onSelect)
        return () => h(UnitDetailCard, { unit })
      },
    })

    const wrapper = mount(Host, { attachTo: document.body })

    try {
      const anchor = wrapper.find('a[data-rule-number="1.1"]')
      expect(anchor.exists()).toBe(true)

      anchor.element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      vi.advanceTimersByTime(150)

      expect(interactionStore.popupState.visible).toBe(true)
      expect(interactionStore.popupState.content).toMatchObject({
        type: 'rule',
        rule: { id: 'core-1' },
      })

      anchor.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(onSelect).toHaveBeenCalledWith(contentStore.rulesById.get('core-1'))
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
      vi.unstubAllGlobals()
      document.body.replaceChildren()
    }
  })

  it('keeps an inactive Index rule reference clickable and disables a broken one', () => {
    const entry: IndexEntry = {
      id: 'idx1',
      module_id: 'core',
      parent_id: null,
      term: 'Term',
      definition: 'See {{L:exp:E.1}} and {{L:9.9}}.',
      notes: null,
      relations: { rule_refs: ['exp:E.1', '9.9'] },
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }

    const wrapper = shallowMount(IndexEntryResult, {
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
