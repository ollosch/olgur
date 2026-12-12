import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

const mockGet = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: vi.fn(),
    put: mockPut,
    del: vi.fn(),
    patch: vi.fn(),
    loading: mockLoading,
  })),
}))

const cacheMock = vi.hoisted(() => ({
  getCachedContent: vi.fn(),
  getCachedSystem: vi.fn(),
  getCachedManifest: vi.fn(),
  isCached: vi.fn(),
  refreshIfStale: vi.fn(),
}))

vi.mock('@/stores/cacheStore', () => ({
  useCacheStore: vi.fn(() => cacheMock),
}))

import SystemView from '@/views/SystemView.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useOnline } from '@/composables/useOnline'
import type { GameDatum, Membership, Module, Rule, System } from '@/types/domain'

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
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

function makeModule(id: string, isCore: boolean, sortOrder: number, canEdit = false): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: isCore,
    sort_order: sortOrder,
    draft_revision: 0,
    permissions: {
      'module.update': canEdit,
      'module.delete': false,
      'content.view_live': true,
      'content.view_released': false,
      'content.edit': canEdit,
      'content.proofread': false,
      'version.publish': canEdit,
      'version.amend_latest': canEdit,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(id: string, moduleId: string, number: string): Rule {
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
  }
}

function makeMembership(): Membership {
  return {
    id: 'mem1',
    system_id: 'sys1',
    user_id: 'user1',
    admin: false,
    config: { selected_module_id: null },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const emptyGameData: GameDatum[] = []

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      {
        path: '/systems/:systemId',
        name: 'system',
        component: SystemView,
        children: [
          {
            path: 'rule/:ruleId',
            name: 'system-rule',
            component: RuleDetailView,
          },
          {
            path: 'game-data/:gameDatumId',
            name: 'system-game-datum',
            component: { template: '<div />' },
          },
        ],
      },
    ],
  })
}

function mockSystemLoad(
  options: { failExpansionRules?: boolean; editor?: boolean; tocDepth?: number } = {},
) {
  const core = makeModule('core', true, 0, options.editor === true)
  const exp = makeModule('exp', false, 1, options.editor === true)
  const system = makeSystem('sys1')
  if (options.tocDepth !== undefined) system.config!.toc_depth = options.tocDepth

  mockGet.mockImplementation((url: string) => {
    if (url === '/systems/sys1') {
      return Promise.resolve({ ok: true, data: { data: system } })
    }
    if (url === '/systems/sys1/modules') {
      return Promise.resolve({ ok: true, data: { data: [core, exp] } })
    }
    if (url === '/systems/sys1/manifest') {
      return Promise.resolve({ ok: true, data: { data: { modules: [] } } })
    }
    if (url === '/systems/sys1/modules/core/rules') {
      return Promise.resolve({
        ok: true,
        data: { data: [makeRule('core-1', 'core', '1.1')] },
      })
    }
    if (url === '/systems/sys1/modules/exp/rules') {
      if (options.failExpansionRules) {
        return Promise.reject({ type: 'network', message: 'Failed' })
      }
      return Promise.resolve({
        ok: true,
        data: { data: [makeRule('exp-1', 'exp', 'E.1')] },
      })
    }
    if (url.endsWith('/index-entries') || url.endsWith('/game-data')) {
      return Promise.resolve({
        ok: true,
        data: { data: url.endsWith('/game-data') ? emptyGameData : [] },
      })
    }
    return Promise.resolve({ ok: true, data: { data: [] } })
  })
}

async function mountSystemView(pinia = createPinia(), path = '/systems/sys1') {
  setActivePinia(pinia)
  useOnline().online.value = true
  useMembershipStore().setMembership('sys1', makeMembership())

  const router = buildRouter()
  await router.push(path)
  await router.isReady()

  const wrapper = mount(defineComponent({ template: '<router-view />' }), {
    global: {
      plugins: [pinia, router],
      stubs: {
        ...dialogStubs(),
        SystemHeader: true,
        LeftPanelContent: true,
        ToolModal: true,
        SopModal: true,
        TableBrowserModal: true,
        VersionStatusBadge: true,
      },
    },
  })

  await flushPromises()
  return wrapper
}

describe('SystemView content loading', () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPut.mockReset()
    cacheMock.getCachedContent.mockReset()
    cacheMock.getCachedSystem.mockReset()
    cacheMock.getCachedManifest.mockReset()
    cacheMock.isCached.mockReset()
    cacheMock.refreshIfStale.mockReset()
    cacheMock.getCachedContent.mockResolvedValue(undefined)
    cacheMock.getCachedSystem.mockResolvedValue(null)
    cacheMock.getCachedManifest.mockResolvedValue(null)
    cacheMock.isCached.mockReturnValue(false)
    cacheMock.refreshIfStale.mockResolvedValue(undefined)
    useOnline().online.value = true
  })

  it('waits for every readable module, including an inactive one, before showing the reader', async () => {
    mockSystemLoad()
    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    expect(contentStore.rulesByModule['core']?.map((r) => r.id)).toEqual(['core-1'])
    expect(contentStore.rulesByModule['exp']?.map((r) => r.id)).toEqual(['exp-1'])
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Loading…')
  })

  it('keeps an open Live editor and unsaved input through disconnect and reconnect', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    const textarea = wrapper.find('#rule-content')
    expect(textarea.exists()).toBe(true)
    await textarea.setValue('Unsaved offline edit')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    online.online.value = false
    await flushPromises()

    expect(contentStore.liveSessionActive).toBe(true)
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentValue()).toBe('Unsaved offline edit')
    expect(wrapper.text()).toContain('Your changes are kept in this window')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).not.toHaveBeenCalled()
    expect(contentValue()).toBe('Unsaved offline edit')

    mockPut.mockResolvedValue({
      ok: true,
      data: {
        data: {
          ...ruleBefore!,
          title: 'Unsaved offline edit',
        },
      },
    })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.dispatchEvent(new Event('online'))
    await flushPromises()

    expect(contentValue()).toBe('Unsaved offline edit')
    expect(wrapper.text()).not.toContain('Your changes are kept in this window')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPut).toHaveBeenCalledTimes(1)
    expect(mockPut.mock.calls[0]?.[1]).toMatchObject({ content: 'Unsaved offline edit' })
    vi.unstubAllGlobals()
  })

  it('recovers a failed module load from Retry without clearing open editor input', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0 })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('Keep this while retrying')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    contentStore.indexEntriesByModule = {}
    const original = mockGet.getMockImplementation()
    expect(original).toBeDefined()
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/modules/core/index-entries') {
        return Promise.reject({ type: 'network' })
      }
      return original!(url)
    })

    await contentStore.fetchIndexEntries('sys1', 'core')
    await nextTick()
    expect(contentStore.hasContentLoadFailures).toBe(true)

    mockGet.mockImplementation(original!)
    await wrapper.find('[data-test="content-load-error"] button').trigger('click')
    await flushPromises()

    expect(contentStore.indexEntriesByModule['core']).toEqual([])
    expect(contentStore.hasContentLoadFailures).toBe(false)
    expect(contentValue()).toBe('Keep this while retrying')
  })

  it('keeps the reader blocked while same-system re-entry loads are pending', async () => {
    mockSystemLoad()
    const pinia = createPinia()
    const first = await mountSystemView(pinia)
    first.unmount()

    const contentStore = useContentStore()
    contentStore.rulesByModule = {}
    contentStore.indexEntriesByModule = {}
    contentStore.gameDataByModule = {}

    const original = mockGet.getMockImplementation()
    expect(original).toBeDefined()
    let releaseExpansion: ((value: unknown) => void) | undefined
    mockGet.mockImplementation((url: string) => {
      if (url === '/systems/sys1/modules/exp/rules') {
        return new Promise((resolve) => {
          releaseExpansion = resolve
        })
      }

      return original!(url)
    })

    const second = await mountSystemView(pinia)
    await nextTick()

    expect(second.text()).toContain('Loading…')
    expect(releaseExpansion).toBeDefined()

    releaseExpansion!({
      ok: true,
      data: { data: [makeRule('exp-1', 'exp', 'E.1')] },
    })
    await flushPromises()

    expect(second.text()).not.toContain('Loading…')
    expect(contentStore.rulesByModule['exp']?.map((r) => r.id)).toEqual(['exp-1'])
  })

  it('reports a module load failure instead of presenting its rules as unavailable', async () => {
    mockSystemLoad({ failExpansionRules: true })
    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(contentStore.rulesByModule['exp']).toBeUndefined()
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Some content failed to load')
    expect(contentStore.ruleReferenceState('E.1', { moduleId: 'exp' })).toBe('error')
  })
})
