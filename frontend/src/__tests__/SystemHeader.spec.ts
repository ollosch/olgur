import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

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
}))

vi.mock('@/components/ui/dialog', () => {
  const Dialog = defineComponent({
    name: 'DialogStub',
    props: { open: { type: Boolean, default: false } },
    emits: ['update:open'],
    template: '<div v-if="open"><slot /></div>',
  })
  return {
    Dialog,
    DialogContent: passthrough('DialogContentStub'),
    DialogHeader: passthrough('DialogHeaderStub'),
    DialogTitle: passthrough('DialogTitleStub'),
    DialogDescription: passthrough('DialogDescriptionStub'),
    DialogFooter: passthrough('DialogFooterStub'),
  }
})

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
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useSystemStore } from '@/stores/system'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  createTestRouter,
  makeGameDatum,
  makeMembership,
  makeRule,
  makeSystem,
} from './helpers/fakeContentSource'
import { makeFormationDatum } from './helpers/formationFixtures'
import type { GameDatum, ModulePermissions, Rule } from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function seedSystem(
  permissions: Partial<ModulePermissions>,
  options: { slug?: string } = {},
): Promise<void> {
  await contentSource.seedSystem({
    slug: options.slug,
    modules: [{ id: 'mod1', permissions }],
  })
}

function buildRouter(initial = '/') {
  return createTestRouter(
    [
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
    initial,
  )
}

function mountHeader() {
  return mount(SystemHeader, {
    global: { plugins: [buildRouter()] },
  })
}

async function seedLoadedRules(items: Rule[]): Promise<void> {
  contentSource.seedDraftKind({ moduleId: 'mod1', kind: 'rules', items })
  await useContentStore().fetchRules('sys1', 'mod1')
}

async function seedLoadedGameData(items: GameDatum[]): Promise<void> {
  contentSource.seedDraftKind({ moduleId: 'mod1', kind: 'game-data', items })
  await useContentStore().fetchGameData('sys1', 'mod1')
}

// ─────────────────────────────────────────────────────────────────────────────

describe('SystemHeader — draft/release switch', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  describe('view mode switch', () => {
    it('shows the switch when the user can view draft content', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Draft')
      expect(wrapper.text()).toContain('Release')
    })

    it('hides the switch when the user has no draft access', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('hides the switch when offline', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      useOnline().online.value = false
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('hides the switch for a signed-out device-local reader', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      useContentStore().setLocalReader(true)
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(false)
    })

    it('shows the switch offline when a Draft copy is saved on the device', async () => {
      await seedSystem({ 'content.view_released': true })
      useContentStore().cachedDraftModuleIds = new Set(['mod1'])
      useOnline().online.value = false

      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="view-switch"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Draft')
    })

    it('keeps the outgoing label while a slow switch runs and commits the target atomically', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      contentSource.seedManifest({ moduleId: 'mod1', versionId: 'v-mod1' })
      await store.fetchManifest('sys1')

      contentSource.seedSavedCopy({
        source: 'draft',
        kind: 'rules',
        items: [makeRule('draft-1', { number: '1.1' })],
      })

      // Choose Draft through the saved device choice, then load its content.
      useReaderContextStore().setSourceMode('sys1', 'draft')
      store.initializeSourceMode()
      await store.fetchRules('sys1', 'mod1')

      contentSource.seedSavedCopy({
        source: 'release',
        kind: 'rules',
        versionId: 'v-mod1',
        items: [makeRule('snap-1', { number: '1.1' })],
      })
      const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })

      const router = buildRouter('/systems/sys1/rule/draft-1')
      await router.isReady()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(wrapper.find('[data-test="view-switch"]').attributes('data-mode')).toBe('draft')
      expect(store.rulesById.has('draft-1')).toBe(true)
      expect(replace).not.toHaveBeenCalled()

      deferred.resolve(0)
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
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      const switchSpy = vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: true,
        reason: 'switched',
        mode: 'release',
        ruleId: 'snap-1',
        failures: [],
      })
      const resolveSpy = vi.spyOn(store, 'resolveRuleReference')
      const openRule = makeRule('draft-1', { number: '1.1' })
      await seedLoadedRules([openRule])

      const router = buildRouter('/systems/sys1/rule/draft-1')
      await router.isReady()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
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
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: true,
        reason: 'switched',
        mode: 'release',
        ruleId: null,
        failures: [],
      })

      await seedLoadedRules([makeRule('draft-1', { number: '1.1' })])
      const router = buildRouter('/systems/sys1/rule/draft-1')
      await router.isReady()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(replace).toHaveBeenCalledWith({ name: 'system', params: { systemId: 'sys1' } })
    })

    it('does not navigate when the switch is refused', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.view_released': true })
      const store = useContentStore()
      vi.spyOn(store, 'switchViewMode').mockResolvedValue({
        ok: false,
        reason: 'failed',
        mode: 'draft',
        ruleId: null,
        failures: [],
      })

      await seedLoadedRules([makeRule('draft-1', { number: '1.1' })])
      const router = buildRouter('/systems/sys1/rule/draft-1')
      await router.isReady()
      const replace = vi.spyOn(router, 'replace')
      const wrapper = mount(SystemHeader, {
        global: { plugins: [router] },
      })

      wrapper.findComponent({ name: 'TabsStub' }).vm.$emit('update:modelValue', 'release')
      await flushPromises()

      expect(replace).not.toHaveBeenCalled()
    })
  })

  describe('proofread menu item', () => {
    beforeEach(async () => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
      await seedSystem({ 'content.view_released': true })
    })

    it('shows Proofread when the store offers the system proofread surface', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.proofread': true })

      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Proofread')
    })

    it('hides Proofread when the store does not offer it', async () => {
      await seedSystem({ 'content.view_draft': true, 'content.proofread': false })

      const wrapper = mountHeader()

      expect(wrapper.text()).not.toContain('Proofread')
    })
  })

  describe('broken links menu item', () => {
    beforeEach(async () => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
      await seedSystem({ 'content.view_released': true })
    })

    it('shows Broken Links when the store grants lint', async () => {
      await seedSystem({ 'content.view_released': true, 'content.edit': true })

      expect(mountHeader().text()).toContain('Broken Links')
    })

    it('hides Broken Links when the store denies lint', async () => {
      await seedSystem({ 'content.view_released': true, 'content.edit': false })

      expect(mountHeader().text()).not.toContain('Broken Links')
    })
  })

  describe('module selector in system menu', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    async function seedSelectableModules(nonCore: string[]): Promise<void> {
      const permissions: Partial<ModulePermissions> = { 'content.view_released': true }
      await contentSource.seedSystem({
        modules: [
          { id: 'core', permissions, isCore: true, sortOrder: 0 },
          ...nonCore.map((id, index) => ({
            id,
            permissions,
            isCore: false,
            sortOrder: index + 1,
          })),
        ],
      })
      useMembershipStore().setMembership('sys1', makeMembership('sys1', {}))
    }

    it('renders the sole non-core module so Core-only browsing can reach it', async () => {
      await seedSelectableModules(['exp1'])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="system-menu"]').exists()).toBe(true)
      expect(wrapper.find('[data-module-id="all"]').exists()).toBe(true)
      expect(wrapper.find('[data-module-id="exp1"]').exists()).toBe(true)
    })

    it('renders module items in the system menu when multiple non-core modules exist', async () => {
      await seedSelectableModules(['exp1', 'exp2'])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-module-id="all"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('Module exp1')
      expect(wrapper.text()).toContain('Module exp2')
    })

    it('shows the selected module name as the active label', async () => {
      await seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership(
        'sys1',
        makeMembership('sys1', { selected_module_id: 'exp2' }),
      )
      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Active module: Module exp2')
    })

    it('labels an empty selection as Core only', async () => {
      await seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership(
        'sys1',
        makeMembership('sys1', { selected_module_id: null }),
      )
      const wrapper = mountHeader()

      expect(wrapper.text()).toContain('Active module: Core only')
      expect(wrapper.text()).toContain('Core only')
    })

    it('selecting a module persists the choice and re-scopes the active modules', async () => {
      await seedSelectableModules(['exp1', 'exp2'])
      contentSource.respondTo('patch', '/me/memberships/sys1', {
        ok: true,
        data: { data: makeMembership('sys1', { selected_module_id: 'exp1' }) },
      })

      const wrapper = mountHeader()
      const contentStore = useContentStore()

      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])

      await wrapper.find('[data-module-id="exp1"]').trigger('click')
      await flushPromises()

      expect(contentSource.writes('patch')).toContainEqual(
        expect.objectContaining({
          url: '/me/memberships/sys1',
          body: { config: { selected_module_id: 'exp1' } },
        }),
      )
      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core', 'exp1'])
    })

    it('selecting "Core only" clears the module selection', async () => {
      await seedSelectableModules(['exp1', 'exp2'])
      useMembershipStore().setMembership(
        'sys1',
        makeMembership('sys1', { selected_module_id: 'exp1' }),
      )
      contentSource.respondTo('patch', '/me/memberships/sys1', {
        ok: true,
        data: { data: makeMembership('sys1', { selected_module_id: null }) },
      })

      const wrapper = mountHeader()
      const contentStore = useContentStore()

      await wrapper.find('[data-module-id="all"]').trigger('click')
      await flushPromises()

      expect(contentSource.writes('patch')).toContainEqual(
        expect.objectContaining({
          url: '/me/memberships/sys1',
          body: { config: { selected_module_id: null } },
        }),
      )
      expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    })
  })

  describe('retry connection in system menu', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
      mockToastSuccess.mockReset()
      mockToastError.mockReset()
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      useOnline().online.value = true
    })

    it('hides the retry item while online and shows it when offline', () => {
      const onlineHeader = mountHeader()
      expect(onlineHeader.find('[data-test="retry-connection"]').exists()).toBe(false)

      useOnline().online.value = false
      const offlineHeader = mountHeader()
      const retry = offlineHeader.find('[data-test="retry-connection"]')
      expect(retry.exists()).toBe(true)
      expect(retry.text()).toBe('Retry connection')
    })

    it('probes connectivity, restores account/session state, and clears the retry item when back online', async () => {
      useOnline().online.value = false
      const fetchMock = vi.fn().mockResolvedValue({ ok: true })
      vi.stubGlobal('fetch', fetchMock)
      const authStore = useAuthStore()
      const systemStore = useSystemStore()
      systemStore.currentSystem = makeSystem('sys1')
      const bootstrap = vi.spyOn(authStore, 'bootstrap').mockResolvedValue()
      const enterSystem = vi.spyOn(systemStore, 'enterSystem').mockResolvedValue()
      const wrapper = mountHeader()

      await wrapper.find('[data-test="retry-connection"]').trigger('click')
      await flushPromises()

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ method: 'HEAD' }),
      )
      expect(bootstrap).toHaveBeenCalledTimes(1)
      expect(enterSystem).toHaveBeenCalledWith('sys1')
      expect(useOnline().online.value).toBe(true)
      expect(wrapper.find('[data-test="retry-connection"]').exists()).toBe(false)
      expect(mockToastSuccess).toHaveBeenCalledWith('Back online.')
      expect(mockToastError).not.toHaveBeenCalled()
    })

    it('refreshes the current system without re-bootstrapping an existing account', async () => {
      useOnline().online.value = false
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
      const authStore = useAuthStore()
      const systemStore = useSystemStore()
      authStore.user = {
        id: 'user1',
        name: 'Test User',
        email: 'test@example.com',
        super_admin: false,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      }
      systemStore.currentSystem = makeSystem('sys1')
      const bootstrap = vi.spyOn(authStore, 'bootstrap').mockResolvedValue()
      const enterSystem = vi.spyOn(systemStore, 'enterSystem').mockResolvedValue()
      const wrapper = mountHeader()

      await wrapper.find('[data-test="retry-connection"]').trigger('click')
      await flushPromises()

      expect(bootstrap).not.toHaveBeenCalled()
      expect(enterSystem).toHaveBeenCalledWith('sys1')
      expect(useOnline().online.value).toBe(true)
      expect(mockToastSuccess).toHaveBeenCalledWith('Back online.')
    })

    it('keeps the retry item and reports failure when connectivity is still unavailable', async () => {
      useOnline().online.value = false
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
      const authStore = useAuthStore()
      const bootstrap = vi.spyOn(authStore, 'bootstrap').mockResolvedValue()
      const wrapper = mountHeader()

      await wrapper.find('[data-test="retry-connection"]').trigger('click')
      await flushPromises()

      expect(bootstrap).not.toHaveBeenCalled()
      expect(useOnline().online.value).toBe(false)
      expect(wrapper.find('[data-test="retry-connection"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="retry-connection"]').text()).toBe('Retry connection')
      expect(mockToastError).toHaveBeenCalledWith('Still offline — could not reach the server.')
      expect(mockToastSuccess).not.toHaveBeenCalled()
    })
  })

  describe('Sequence of Play toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('is hidden when the active Modules provide no SOP', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('button[title="SOP"]').exists()).toBe(false)
    })

    it('toggles the shared SOP surface when clicked with an active SOP', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([
        makeGameDatum('sop-1', { type: 'sop', slug: 'asop', name: 'Sequence' }),
      ])
      const wrapper = mountHeader()
      const gameDataPanel = useGameDataPanelStore()

      await wrapper.find('button[title="SOP"]').trigger('click')

      expect(gameDataPanel.sopOpen).toBe(true)
    })

    it('highlights the button while the SOP surface is open', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([
        makeGameDatum('sop-1', { type: 'sop', slug: 'asop', name: 'Sequence' }),
      ])
      useGameDataPanelStore().sopOpen = true
      const wrapper = mountHeader()
      const button = wrapper.find('button[title="SOP"]')

      expect(button.attributes('aria-pressed')).toBe('true')
      expect(button.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))
    })
  })

  describe('Terrain Effects Chart toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('is hidden when there is no current system', () => {
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="terrain-chart-toolbar-button"]').exists()).toBe(false)
    })

    it('is hidden when the current system is not ASL', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="terrain-chart-toolbar-button"]').exists()).toBe(false)
    })

    it('toggles the Terrain Effects Chart surface with pressed state on ASL', async () => {
      await seedSystem({ 'content.view_released': true }, { slug: 'asl' })
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      const button = wrapper.find('[data-test="terrain-chart-toolbar-button"]')

      expect(button.exists()).toBe(true)
      expect(button.attributes('title')).toBe('Terrain Effects Chart')
      expect(button.attributes('aria-label')).toBe('Terrain Effects Chart')
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).not.toContain('bg-muted')

      await button.trigger('click')
      expect(panel.terrainChartOpen).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      expect(button.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))

      await button.trigger('click')
      expect(panel.terrainChartOpen).toBe(false)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).not.toContain('bg-muted')
    })

    it('replaces another open tool when clicked', async () => {
      await seedSystem({ 'content.view_released': true }, { slug: 'asl' })
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      panel.openSop()

      await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')

      expect(panel.terrainChartOpen).toBe(true)
      expect(panel.sopOpen).toBe(false)
    })
  })

  describe('Tank Tool toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('is hidden when the active Modules provide no vehicles or ordnance', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([makeGameDatum('table-ambush', { name: 'Ambush', slug: 'ambush' })])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="tank-tool-toolbar-button"]').exists()).toBe(false)
    })

    it('shows when active vehicles exist and toggles the Tank Tool surface with pressed state', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([
        makeGameDatum('vehicle-panther', {
          module_id: 'mod1',
          type: 'vehicle',
          slug: 'panther',
          name: 'PzKpfw V Panther',
        }),
      ])
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      const button = wrapper.find('[data-test="tank-tool-toolbar-button"]')

      expect(button.exists()).toBe(true)
      expect(button.attributes('title')).toBe('Tank Tool')
      expect(button.attributes('aria-label')).toBe('Tank Tool')
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).not.toContain('bg-muted')

      await button.trigger('click')
      expect(panel.tankToolOpen).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      expect(button.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))

      await button.trigger('click')
      expect(panel.tankToolOpen).toBe(false)
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).not.toContain('bg-muted')
    })

    it('shows when only active ordnance exist', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([
        makeGameDatum('ordnance-88', {
          module_id: 'mod1',
          type: 'ordnance',
          slug: '88l',
          name: '88mm Gun',
        }),
      ])
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="tank-tool-toolbar-button"]').exists()).toBe(true)
    })

    it('replaces another open tool when clicked', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([
        makeGameDatum('vehicle-panther', {
          module_id: 'mod1',
          type: 'vehicle',
          slug: 'panther',
        }),
      ])
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      panel.openSop()

      await wrapper.find('[data-test="tank-tool-toolbar-button"]').trigger('click')

      expect(panel.tankToolOpen).toBe(true)
      expect(panel.sopOpen).toBe(false)
    })
  })

  describe('Formation Manager toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('is hidden when the active Modules provide no formation roster', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="formation-manager-toolbar-button"]').exists()).toBe(false)
    })

    it('toggles the shared Formation Manager surface when an active roster exists', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([makeFormationDatum()])
      const wrapper = mountHeader()
      const gameDataPanel = useGameDataPanelStore()
      const button = wrapper.find('[data-test="formation-manager-toolbar-button"]')

      expect(button.exists()).toBe(true)
      expect(button.attributes('title')).toBe('Formation Manager')

      await button.trigger('click')
      expect(gameDataPanel.formationManagerOpen).toBe(true)
      expect(button.attributes('aria-pressed')).toBe('true')
      expect(button.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))
    })
  })

  describe('Tables toolbar button', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('is hidden when there are no active tables', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('button[title="Tables"]').exists()).toBe(false)
    })

    it('opens the Table surface directly with the first active table and toggles it closed', async () => {
      await seedSystem({ 'content.view_draft': true })
      const tables = [
        makeGameDatum('table-ambush', { name: 'A11.4 Ambush', slug: 'ambush' }),
        makeGameDatum('table-ift', { name: 'Infantry Fire Table', slug: 'ift' }),
      ]
      await seedLoadedGameData(tables)
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      const button = wrapper.find('[data-test="tables-toolbar-button"]')

      expect(button.exists()).toBe(true)
      expect(button.attributes('title')).toBe('Tables')
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(false)

      await button.trigger('click')

      expect(panel.tableOpen).toBe(true)
      expect(panel.selectedTableId).toBe('table-ambush')
      expect(button.attributes('aria-pressed')).toBe('true')
      expect(button.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))
      expect(wrapper.find('[data-test="table-picker-dialog"]').exists()).toBe(false)

      await button.trigger('click')

      expect(panel.tableOpen).toBe(false)
      expect(panel.selectedTableId).toBe('table-ambush')
      expect(button.attributes('aria-pressed')).toBe('false')
      expect(button.classes()).not.toContain('bg-muted')
    })

    it('reopens the remembered table instead of the first active table', async () => {
      await seedSystem({ 'content.view_draft': true })
      const tables = [
        makeGameDatum('table-ambush', { name: 'A11.4 Ambush', slug: 'ambush' }),
        makeGameDatum('table-ift', { name: 'Infantry Fire Table', slug: 'ift' }),
      ]
      await seedLoadedGameData(tables)
      const panel = useGameDataPanelStore()
      panel.openTable('table-ift')
      panel.closeTable()
      const wrapper = mountHeader()
      const button = wrapper.find('[data-test="tables-toolbar-button"]')

      await button.trigger('click')

      expect(panel.tableOpen).toBe(true)
      expect(panel.selectedTableId).toBe('table-ift')
    })

    it('replaces another open tool when clicked', async () => {
      await seedSystem({ 'content.view_draft': true })
      await seedLoadedGameData([makeGameDatum('table-ambush', { name: 'Ambush', slug: 'ambush' })])
      const wrapper = mountHeader()
      const panel = useGameDataPanelStore()
      panel.openSop()

      await wrapper.find('[data-test="tables-toolbar-button"]').trigger('click')

      expect(panel.tableOpen).toBe(true)
      expect(panel.sopOpen).toBe(false)
    })
  })

  describe('retired table bookmark controls', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('does not render inline table bookmark controls', async () => {
      await seedSystem({ 'content.view_released': true })
      const wrapper = mountHeader()

      expect(wrapper.find('[data-test="inline-bookmark"]').exists()).toBe(false)
      expect(wrapper.find('[data-test="bookmark-more"]').exists()).toBe(false)
    })
  })

  describe('system name link', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      contentSource.reset()
      useOnline().online.value = true
    })

    it('navigates to the root TOC when clicked', async () => {
      await seedSystem({ 'content.view_released': true })
      const router = buildRouter()
      const push = vi.spyOn(router, 'push')

      const wrapper = mount(SystemHeader, {
        global: { plugins: [router] },
      })

      await wrapper.find('button[title="Table of contents"]').trigger('click')

      expect(push).toHaveBeenCalledWith({ name: 'system', params: { systemId: 'sys1' } })
    })
  })
})
