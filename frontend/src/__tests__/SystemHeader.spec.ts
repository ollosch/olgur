import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { defineComponent } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockPatch = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    patch: mockPatch,
    loading: mockLoading,
  })),
}))

// ─── Mock the cache read and manifest request seams so a switch can be held open ─
const { mockGetCachedSourceContent } = vi.hoisted(() => ({
  mockGetCachedSourceContent: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => ({
    getCachedSourceContent: mockGetCachedSourceContent,
    getCachedSystem: vi.fn().mockResolvedValue(null),
    getCachedManifest: vi.fn().mockResolvedValue(undefined),
  })),
}))

const { mockRequest } = vi.hoisted(() => ({ mockRequest: vi.fn() }))

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  return { ...actual, request: mockRequest }
})

function passthrough(name: string) {
  return defineComponent({ name, template: '<div><slot /></div>' })
}

// ─── Stub the reka-ui-backed UI primitives ─────────────────────────────────────
vi.mock('@/components/ui/button', () => ({
  Button: defineComponent({
    name: 'ButtonStub',
    inheritAttrs: false,
    template: '<button v-bind="$attrs"><slot /></button>',
  }),
}))

vi.mock('@/components/ui/tabs', () => ({
  Tabs: defineComponent({
    name: 'TabsStub',
    props: { modelValue: { type: String, default: '' } },
    emits: ['update:modelValue'],
    template: '<div data-test="view-switch" :data-mode="modelValue"><slot /></div>',
  }),
  TabsList: passthrough('TabsListStub'),
  TabsTrigger: defineComponent({
    name: 'TabsTriggerStub',
    template: '<button><slot /></button>',
  }),
}))

vi.mock('@/components/ui/sheet', () => ({
  Sheet: passthrough('SheetStub'),
  SheetContent: passthrough('SheetContentStub'),
  SheetTrigger: passthrough('SheetTriggerStub'),
}))

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: passthrough('DropdownMenuStub'),
  DropdownMenuContent: passthrough('DropdownMenuContentStub'),
  DropdownMenuItem: defineComponent({
    name: 'DropdownMenuItemStub',
    inheritAttrs: false,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  }),
  DropdownMenuLabel: passthrough('DropdownMenuLabelStub'),
  DropdownMenuSeparator: passthrough('DropdownMenuSeparatorStub'),
  DropdownMenuTrigger: passthrough('DropdownMenuTriggerStub'),
}))

vi.mock('@/components/systems/LeftPanelContent.vue', () => ({
  default: passthrough('LeftPanelContentStub'),
}))

vi.mock('@/components/systems/ManageMembersDialog.vue', () => ({
  default: passthrough('ManageMembersDialogStub'),
}))

vi.mock('@/components/systems/BrokenLinksDialog.vue', () => ({
  default: passthrough('BrokenLinksDialogStub'),
}))

vi.mock('@/components/systems/ProofreadDialog.vue', () => ({
  default: passthrough('ProofreadDialogStub'),
}))

import SystemHeader from '@/components/systems/SystemHeader.vue'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useOnline } from '@/composables/useOnline'
import type {
  Module,
  ModulePermissions,
  System,
  Membership,
  Rule,
  ManifestEntry,
} from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: null,
    permissions: { 'system.manage': false, 'membership.manage': false, 'module.create': false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makePermissions(overrides: Partial<ModulePermissions> = {}): ModulePermissions {
  return {
    'module.update': false,
    'module.delete': false,
    'content.view_draft': false,
    'content.view_released': false,
    'content.edit': false,
    'content.proofread': false,
    'version.publish': false,
    'version.amend_latest': false,
    'subscription.manage': false,
    ...overrides,
  }
}

function makeModule(id: string, permissions: ModulePermissions, isCore = true): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: 0,
    draft_revision: 0,
    permissions,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function seedSystem(permissions: Partial<ModulePermissions>): void {
  const systemStore = useSystemStore()
  systemStore.currentSystem = makeSystem('sys1')
  systemStore.modulesBySystem['sys1'] = [makeModule('mod1', makePermissions(permissions))]
}

function makeMembership(bookmarks: Membership['config']): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: bookmarks,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/login', name: 'login', component: { template: '<div />' } },
      { path: '/profile', name: 'profile', component: { template: '<div />' } },
      { path: '/settings', name: 'settings', component: { template: '<div />' } },
      { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: { template: '<div />' },
      },
    ],
  })
}

function mountHeader(selectedRule: Rule | null = null) {
  return mount(SystemHeader, {
    props: {
      selectedRule,
      getModuleRules: () => [],
      buildTopLevelRules: () => [],
    },
    global: { plugins: [buildRouter()] },
  })
}

function makeRule(id: string, number: string, moduleId = 'mod1'): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number,
    title: `Rule ${id}`,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeManifestEntry(moduleId = 'mod1'): ManifestEntry {
  return {
    module_id: moduleId,
    version_id: `v-${moduleId}`,
    version_string: '1.0',
    released_at: '2024-01-01T00:00:00Z',
    revision: 0,
    content: {
      rules: `https://cdn.example.com/${moduleId}/rules.json`,
      index: `https://cdn.example.com/${moduleId}/index.json`,
      'game-data': `https://cdn.example.com/${moduleId}/game-data.json`,
    },
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('SystemHeader — draft/release switch', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockGet.mockResolvedValue({ ok: true, data: { data: [] } })
    mockRequest.mockReset()
    mockRequest.mockResolvedValue([])
    mockGetCachedSourceContent.mockReset()
    mockGetCachedSourceContent.mockResolvedValue(undefined)
    useOnline().online.value = true
  })

  describe('view mode switch', () => {
    it('shows the switch when the user can view draft content', () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Draft')
      expect(wrapper.text()).toContain('Release')
    })

    it('hides the switch when the user has no draft access', () => {
      seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('hides the switch when offline', () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      useOnline().online.value = false
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('hides the switch for a signed-out device-local reader', () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      useContentStore().setLocalReader(true)
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('shows the switch offline when a Draft copy is saved on the device', () => {
      seedSystem({ 'content.view_released': true })
      useContentStore().cachedDraftModuleIds = new Set(['mod1'])
      useOnline().online.value = false

      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Draft')
    })

    it('keeps the outgoing label while a slow switch runs and commits the target atomically', async () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      store.manifestByModule['mod1'] = makeManifestEntry()

      let resolveReleasedRules: ((value: unknown) => void) | undefined
      mockGetCachedSourceContent.mockImplementation((_s, moduleId, source, kind) => {
        if (source === 'draft' && kind === 'rules') {
          return Promise.resolve({
            source: 'draft',
            versionId: null,
            cachedAt: null,
            items: [makeRule('draft-1', '1.1')],
          })
        }
        if (source === 'release' && kind === 'rules') {
          return new Promise((resolve) => {
            resolveReleasedRules = resolve
          })
        }
        return Promise.resolve(undefined)
      })

      // Choose Draft through the saved device choice, then load its content.
      useReaderContextStore().setSourceMode('sys1', 'draft')
      store.initializeSourceMode()
      await store.fetchRules('sys1', 'mod1')

      const router = buildRouter()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        props: {
          selectedRule: makeRule('draft-1', '1.1'),
          getModuleRules: () => [],
          buildTopLevelRules: () => [],
        },
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(wrapper.find('[data-test="view-switch"]').attributes('data-mode')).toBe('draft')
      expect(store.rulesById.has('draft-1')).toBe(true)
      expect(replace).not.toHaveBeenCalled()

      resolveReleasedRules?.({
        source: 'release',
        versionId: 'v-mod1',
        cachedAt: null,
        items: [makeRule('snap-1', '1.1')],
      })
      await flushPromises()

      expect(wrapper.find('[data-test="view-switch"]').attributes('data-mode')).toBe('release')
      expect(store.rulesById.has('snap-1')).toBe(true)
      expect(replace).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'snap-1' },
        query: {},
      })
    })

    it('navigates with the outcome rule id without re-resolving after the switch', async () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      const switchSpy = vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: true,
        reason: 'switched',
        mode: 'release',
        ruleId: 'snap-1',
        failures: [],
      })
      const resolveSpy = vi.spyOn(store, 'resolveRuleReference')
      const openRule = makeRule('draft-1', '1.1')

      const router = buildRouter()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        props: {
          selectedRule: openRule,
          getModuleRules: () => [],
          buildTopLevelRules: () => [],
        },
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(switchSpy).toHaveBeenCalledWith('release', {
        openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
      })
      expect(replace).toHaveBeenCalledWith({
        name: 'system-rule',
        params: { systemId: 'sys1', ruleId: 'snap-1' },
        query: {},
      })
      expect(resolveSpy).not.toHaveBeenCalled()
    })

    it('goes to the system TOC when the open Rule has no counterpart in the target source', async () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: true,
        reason: 'switched',
        mode: 'release',
        ruleId: null,
        failures: [],
      })

      const router = buildRouter()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        props: {
          selectedRule: makeRule('draft-1', '1.1'),
          getModuleRules: () => [],
          buildTopLevelRules: () => [],
        },
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(replace).toHaveBeenCalledWith({ name: 'system', params: { systemId: 'sys1' } })
    })

    it('does not navigate when the switch is refused', async () => {
      seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: false,
        reason: 'failed',
        mode: 'draft',
        ruleId: null,
        failures: [],
      })

      const router = buildRouter()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        props: {
          selectedRule: makeRule('draft-1', '1.1'),
          getModuleRules: () => [],
          buildTopLevelRules: () => [],
        },
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(replace).not.toHaveBeenCalled()
    })
  })

  describe('proofread menu item', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      useOnline().online.value = true
      seedSystem({ 'content.view_released': true })
    })

    it('shows Proofread when the store offers the system proofread surface', () => {
      vi.spyOn(useContentStore(), 'canProofreadSystem', 'get').mockReturnValue(true)

      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Proofread')
    })

    it('hides Proofread when the store does not offer it', () => {
      vi.spyOn(useContentStore(), 'canProofreadSystem', 'get').mockReturnValue(false)

      const wrapper = mountHeader()

      expect(wrapper.text()).not.toContain('Proofread')
    })
  })

  describe('broken links menu item', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      useOnline().online.value = true
      seedSystem({ 'content.view_released': true })
    })

    it('shows Broken Links when the store grants lint', () => {
      vi.spyOn(useContentStore(), 'canLint', 'get').mockReturnValue(true)

      expect(mountHeader().text()).toContain('Broken Links')
    })

    it('hides Broken Links when the store denies lint', () => {
      vi.spyOn(useContentStore(), 'canLint', 'get').mockReturnValue(false)

      expect(mountHeader().text()).not.toContain('Broken Links')
    })
  })

  describe('module selector in system menu', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      mockPatch.mockReset()
      useOnline().online.value = true
    })

    function seedSelectableModules(nonCore: string[]): void {
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      const perms = makePermissions({ 'content.view_released': true })
      systemStore.modulesBySystem['sys1'] = [
        makeModule('core', perms, true),
        ...nonCore.map((id) => makeModule(id, perms, false)),
      ]
      useMembershipStore().setMembership('sys1', makeMembership({}))
    }

    it('renders the sole non-core module so Core-only browsing can reach it', () => {
      seedSelectableModules(['exp1'])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="system-menu"]').exists()).toBe(true)
      expect(wrapper.find('[data-module-id="all"]').exists()).toBe(true)
      expect(wrapper.find('[data-module-id="exp1"]').exists()).toBe(true)
    })

    it('renders module items in the system menu when multiple non-core modules exist', () => {
      seedSelectableModules(['exp1', 'exp2'])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-module-id="all"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Module exp1')
      expect(wrapper.text()).toContain('Module exp2')
    })

    it('shows the selected module name as the active label', () => {
      seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership('sys1', makeMembership({ selected_module_id: 'exp2' }))
      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Active module: Module exp2')
    })

    it('labels an empty selection as Core only', () => {
      seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership('sys1', makeMembership({ selected_module_id: null }))
      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Active module: Core only')
      expect(wrapper.text()).toContain('Core only')
    })

    it('selecting a module persists the choice and re-scopes the active modules', async () => {
      seedSelectableModules(['exp1', 'exp2'])
      mockPatch.mockResolvedValue({
        ok: true,
        data: { data: makeMembership({ selected_module_id: 'exp1' }) },
      })

      const wrapper = mountHeader()
      const contentStore = useContentStore()

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])

      await wrapper.find('[data-module-id="exp1"]').trigger('click')
      await flushPromises()

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { selected_module_id: 'exp1' },
      })
      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core', 'exp1'])
    })

    it('selecting "Core only" clears the module selection', async () => {
      seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership('sys1', makeMembership({ selected_module_id: 'exp1' }))
      mockPatch.mockResolvedValue({
        ok: true,
        data: { data: makeMembership({ selected_module_id: null }) },
      })

      const wrapper = mountHeader()
      const contentStore = useContentStore()

      await wrapper.find('[data-module-id="all"]').trigger('click')
      await flushPromises()

      expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
        config: { selected_module_id: null },
      })
      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    })
  })

  describe('Sequence of Play toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      useOnline().online.value = true
    })

    it('emits openSop when clicked', async () => {
      seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      await wrapper.find('button[title="SOP"]').trigger('click')

      expect(wrapper.emitted('openSop')).toHaveLength(1)
    })
  })

  describe('retired table controls', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      useOnline().online.value = true
    })

    it('does not render a Table Browser button or table bookmark controls', () => {
      seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('button[title="Tables"]').exists()).toBe(false)
      expect(wrapper.find('[data-test="inline-bookmark"]').exists()).toBe(false)
      expect(wrapper.find('[data-test="bookmark-more"]').exists()).toBe(false)
    })
  })

  describe('system name link', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      mockGet.mockReset()
      useOnline().online.value = true
    })

    it('navigates to the root TOC when clicked', async () => {
      seedSystem({ 'content.view_released': true })
      const router = buildRouter()
      const push = vi.spyOn(router, 'push')

      const wrapper = mount(SystemHeader, {
        props: {
          selectedRule: null,
          getModuleRules: () => [],
          buildTopLevelRules: () => [],
        },
        global: { plugins: [router] },
      })

      await wrapper.find('button[title="Table of contents"]').trigger('click')

      expect(push).toHaveBeenCalledWith({ name: 'system', params: { systemId: 'sys1' } })
    })
  })
})
