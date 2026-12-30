import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, type PropType } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => (await import('./helpers/fakeContentSourceMocks')).useApiMock())

vi.mock('@/stores/cacheStore', async () => (await import('./helpers/fakeContentSourceMocks')).cacheStoreMock())

import LeftPanelContent from '@/components/systems/LeftPanelContent.vue'
import RuleDetailChildren from '@/components/systems/RuleDetailChildren.vue'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import type { Rule } from '@/types/domain'
import { contentSource, makeMembership, makeRule } from './helpers/fakeContentSource'

const CreateRuleDialogStub = defineComponent({
  name: 'CreateRuleDialog',
  props: {
    open: { type: Boolean, required: true },
    moduleId: { type: String, required: true },
    defaultParentId: { type: String as PropType<string | null>, default: null },
  },
  emits: ['update:open', 'created'],
  template: '<div data-test="create-dialog" :data-open="String(open)" />',
})

const RuleContentStub = defineComponent({
  name: 'RuleContent',
  props: { content: { type: String, required: true } },
  template: '<span>{{ content }}</span>',
})

function passthrough(name: string) {
  return defineComponent({ name, template: '<div><slot /></div>' })
}

function mountChildEntry() {
  const rule = makeRule('r1', { module_id: 'mod1', number: '1', title: 'Parent', content: 'Body' })
  return mount(RuleDetailChildren, {
    props: { rule, childrenMap: new Map<string | null, Rule[]>(), depth: 0 },
    global: {
      stubs: {
        CreateRuleDialog: CreateRuleDialogStub,
        EditRuleDialog: true,
        DeleteRuleDialog: true,
        RetrofixDialog: true,
        ProofreadToggle: true,
        RuleContent: RuleContentStub,
      },
    },
  })
}

describe('Rule creation entry points', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens the create dialog from the rule detail header with the current Rule as default parent and selects the created Rule', async () => {
    const contentStore = useContentStore()
    vi.spyOn(contentStore, 'canEditContent').mockReturnValue(true)
    const wrapper = mountChildEntry()
    const currentRule = wrapper.props('rule')

    await wrapper.find('button[title="Add rule"]').trigger('click')

    const dialog = wrapper.findComponent(CreateRuleDialogStub)
    expect(dialog.props()).toMatchObject({
      open: true,
      moduleId: 'mod1',
      defaultParentId: currentRule.id,
    })

    const created = makeRule('new-child', {
      module_id: 'mod1',
      parent_id: currentRule.id,
      number: '1.1',
      title: 'New child',
    })
    dialog.vm.$emit('created', created)
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('selectRule')).toEqual([[created]])
  })

  async function seedTree(options: {
    globalRuleNumbers: boolean
    editableModules: string[]
  }): Promise<ReturnType<typeof useContentStore>> {
    await contentSource.seedSystem({
      modules: [
        {
          id: 'core',
          name: 'Core',
          isCore: true,
          permissions: { 'content.view_draft': true, 'content.edit': true },
        },
        {
          id: 'exp',
          name: 'Expansion',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_draft': true, 'content.edit': true },
        },
      ],
      config: { global_rule_numbers: options.globalRuleNumbers, toc_depth: 0 },
    })
    useMembershipStore().setMembership(
      'sys1',
      makeMembership('sys1', { selected_module_id: 'exp' }),
    )
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId: 'core',
      items: [makeRule('core-r1', { module_id: 'core', number: '1', title: 'Core root' })],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId: 'exp',
      items: [makeRule('exp-r1', { module_id: 'exp', number: '2', title: 'Expansion root' })],
    })
    const store = useContentStore()
    await Promise.all([store.fetchRules('sys1', 'core'), store.fetchRules('sys1', 'exp')])
    vi.spyOn(store, 'canEditContent').mockImplementation((moduleId) =>
      options.editableModules.includes(moduleId),
    )
    return store
  }

  async function mountLeftPanel() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
        {
          path: '/systems/:systemId/rule/:ruleId',
          name: 'system-rule',
          component: { template: '<div />' },
        },
      ],
    })
    await router.push('/systems/sys1')
    await router.isReady()
    const wrapper = mount(LeftPanelContent, {
      global: {
        plugins: [router],
        stubs: {
          Tabs: passthrough('Tabs'),
          TabsList: passthrough('TabsList'),
          TabsTrigger: passthrough('TabsTrigger'),
          TabsContent: passthrough('TabsContent'),
          ScrollArea: passthrough('ScrollArea'),
          RuleTreeNode: true,
          IndexTab: true,
          BookmarksTab: true,
          HistoryTab: true,
          CreateRuleDialog: CreateRuleDialogStub,
        },
      },
    })
    return { wrapper, router }
  }

  it('shows a root create action only for editable modules in the per-module tree and selects the created Rule', async () => {
    await seedTree({ globalRuleNumbers: false, editableModules: ['core'] })
    const { wrapper, router } = await mountLeftPanel()

    expect(wrapper.find('[data-test="add-root-rule"][data-module-id="core"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="add-root-rule"][data-module-id="exp"]').exists()).toBe(false)

    await wrapper.find('[data-test="add-root-rule"][data-module-id="core"]').trigger('click')
    const dialog = wrapper.findComponent(CreateRuleDialogStub)
    expect(dialog.props()).toMatchObject({
      open: true,
      moduleId: 'core',
      defaultParentId: null,
    })

    const created = makeRule('new-root', { module_id: 'core', number: '9', title: 'New root' })
    dialog.vm.$emit('created', created)
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-rule')
    expect(router.currentRoute.value.params['ruleId']).toBe('new-root')
  })

  it('offers a concrete root module action for each editable module in the flat tree and hides it when none is editable', async () => {
    await seedTree({ globalRuleNumbers: true, editableModules: ['core', 'exp'] })
    const { wrapper, router } = await mountLeftPanel()

    const coreButton = wrapper.find('[data-test="add-root-rule"][data-module-id="core"]')
    const expButton = wrapper.find('[data-test="add-root-rule"][data-module-id="exp"]')
    expect(coreButton.exists()).toBe(true)
    expect(expButton.exists()).toBe(true)

    await expButton.trigger('click')
    const dialog = wrapper.findComponent(CreateRuleDialogStub)
    expect(dialog.props()).toMatchObject({
      open: true,
      moduleId: 'exp',
      defaultParentId: null,
    })

    const created = makeRule('new-exp-root', { module_id: 'exp', number: '3', title: 'New exp' })
    dialog.vm.$emit('created', created)
    await flushPromises()
    expect(router.currentRoute.value.params['ruleId']).toBe('new-exp-root')
  })

  it('hides all root create actions when no active module is editable', async () => {
    await seedTree({ globalRuleNumbers: true, editableModules: [] })
    const { wrapper } = await mountLeftPanel()

    expect(wrapper.find('[data-test="add-root-rule"]').exists()).toBe(false)
  })
})
