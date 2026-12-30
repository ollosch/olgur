import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

// ─── Install the fake content source at both read boundaries ─────────────────

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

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

import SystemView from '@/views/SystemView.vue'
import { SEARCH_DEBOUNCE_MS } from '@/lib/utils'
import TerrainChartSurface from '@/tools/terrain-chart/components/TerrainChartSurface.vue'
import RuleDetailView from '@/views/RuleDetailView.vue'
import RulePopupOverlay from '@/components/RulePopupOverlay.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import IndexEntryResult from '@/components/systems/IndexEntryResult.vue'
import { dialogStubs } from './helpers/dialogStubs'
import { makeVehicleContent } from './helpers/aslUnitFixtures'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useAuthStore } from '@/stores/auth'
import { useContentStore } from '@/stores/content'
import { useInteractionStore } from '@/stores/interaction'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useHistoryStore } from '@/stores/history'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useReaderEntryStore } from '@/stores/readerEntry'
import { useProofreadStore } from '@/stores/proofread'
import { useSystemStore } from '@/stores/system'
import { useTankToolStore } from '@/tools/tank/store/tankTool'
import { useTerrainChartStore } from '@/tools/terrain-chart/store/terrainChart'
import { useOnline } from '@/composables/useOnline'
import { useGlobalShortcuts } from '@/composables/useGlobalShortcuts'
import { installViewportMatchMedia } from './helpers/responsiveMedia'
import {
  contentSource,
  makeGameDatum,
  makeIndexEntry as sharedIndexEntry,
  makeMembership as sharedMembership,
  makeModule as sharedModule,
  makeRule as sharedRule,
  makeSystem as sharedSystem,
} from './helpers/fakeContentSource'
import type {
  GameDatum,
  IndexEntry,
  Membership,
  Module,
  ModulePermissions,
  Rule,
  System,
  User,
} from '@/types/domain'
import type { SopDocument } from '@/tools/sop/types'

function makeSystem(id: string): System {
  const system = sharedSystem(id)
  system.config = { ...system.config!, global_rule_numbers: false }
  return system
}

function makeModule(id: string, isCore: boolean, sortOrder: number, canEdit = false): Module {
  return sharedModule({
    id,
    isCore,
    sortOrder,
    permissions: {
      'module.update': canEdit,
      'content.view_draft': true,
      'content.view_released': false,
      'content.edit': canEdit,
      'content.proofread': false,
      'version.publish': canEdit,
      'version.amend_latest': canEdit,
    },
  })
}

function makeReleaseModule(id: string, isCore: boolean, sortOrder: number): Module {
  return sharedModule({
    id,
    isCore,
    sortOrder,
    permissions: {
      'content.view_draft': false,
      'content.view_released': true,
    },
  })
}

function makeRule(id: string, moduleId: string, number: string): Rule {
  return sharedRule(id, { module_id: moduleId, number, title: `Rule ${number}`, content: '' })
}

function makeIndexEntry(
  id: string,
  moduleId: string,
  term: string,
  parentId: string | null,
  definition = '',
): IndexEntry {
  return sharedIndexEntry(id, { module_id: moduleId, term, parent_id: parentId, definition })
}

function makeMembership(): Membership {
  return sharedMembership('sys1', { selected_module_id: null })
}

function makeUser(): User {
  return {
    id: 'user1',
    name: 'Test User',
    email: 'test@example.com',
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

const draftPermissions: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

const SystemHeaderStub = defineComponent({
  name: 'SystemHeader',
  setup() {
    const contentStore = useContentStore()
    const gameDataPanel = useGameDataPanelStore()
    return { contentStore, gameDataPanel }
  },
  template:
    '<div><button v-if="contentStore.activeSop" data-test="sop-toolbar-button" :aria-pressed="gameDataPanel.sopOpen" @click="gameDataPanel.toggleSop()">SOP</button><button v-if="contentStore.activeTables.length" data-test="tables-toolbar-button" @click="gameDataPanel.openTable(contentStore.activeTables[0].id)">Tables</button></div>',
})

const portableSopContent: SopDocument = {
  title: 'Portable Sequence of Play',
  topics: {
    groups: [{ slug: 'terrain', label: 'Terrain', ref: 'B', topics: [] }],
  },
  pre_game: {
    label: 'Pre-game Sequence',
    description: [[{ type: 'text', content: 'Pre-game note.' }]],
  },
  phases: [
    {
      label: 'RALLY PHASE',
      parts: [
        {
          label: 'START',
          steps: [
            {
              number: '1.1',
              lines: [[{ type: 'text', content: 'Rally step.' }]],
            },
          ],
        },
      ],
    },
  ],
}

function makeSopContent(label: string, line: string): SopDocument {
  return {
    ...portableSopContent,
    phases: [
      {
        label: `${label} PHASE`,
        parts: [
          {
            label: 'START',
            steps: [
              {
                number: '1.1',
                lines: [[{ type: 'text', content: line }]],
              },
            ],
          },
        ],
      },
    ],
  }
}

const preferenceSopContent: SopDocument = {
  title: 'Preference Sequence',
  topics: {
    groups: [
      {
        slug: 'terrain',
        label: 'Terrain',
        ref: 'B',
        topics: [{ slug: 'bridge', label: 'Bridge', ref: 'B.6' }],
      },
      { slug: 'night', label: 'Night', ref: 'E', topics: [] },
    ],
  },
  phases: [
    {
      label: 'RALLY PHASE',
      parts: [
        {
          label: 'START',
          steps: [
            {
              number: '1.1',
              lines: [
                [{ type: 'text', content: 'Always visible.' }],
                [{ type: 'text', content: 'Night only.', tags: 'night' }],
                [
                  { type: 'text', content: 'Set up' },
                  {
                    type: 'list',
                    delimiter: 'brace',
                    items: [
                      [{ type: 'text', content: 'List item' }],
                      [{ type: 'text', content: 'Second item' }],
                    ],
                  },
                  { type: 'text', content: '.' },
                ],
              ],
            },
          ],
        },
      ],
    },
  ],
}

function makeSopDatum(
  id: string,
  moduleId: string,
  name = 'Portable Sequence of Play',
  content: SopDocument = portableSopContent,
): GameDatum {
  return makeGameDatum(id, {
    module_id: moduleId,
    type: 'sop',
    slug: 'asop',
    name,
    content: content as unknown as Record<string, unknown>,
  })
}

function seedSop(moduleId = 'core', name = 'Portable Sequence of Play', id = `${moduleId}-sop`): GameDatum {
  const datum = makeSopDatum(id, moduleId, name)
  contentSource.seedDraftContent({ moduleId, gameData: [datum] })
  return datum
}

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
        ],
      },
    ],
  })
}

function mockSystemLoad(
  options: {
    failExpansionRules?: boolean
    editor?: boolean
    tocDepth?: number
    slug?: string
    nestedCoreRule?: boolean
  } = {},
) {
  const permissions: Partial<ModulePermissions> = {
    ...draftPermissions,
    'content.edit': options.editor === true,
    'version.publish': options.editor === true,
    'version.amend_latest': options.editor === true,
    'module.update': options.editor === true,
  }
  contentSource.seedServerSystem({
    id: 'sys1',
    slug: options.slug,
    config: {
      global_rule_numbers: false,
      ...(options.tocDepth !== undefined ? { toc_depth: options.tocDepth } : {}),
    },
    modules: [
      { id: 'core', permissions, isCore: true, sortOrder: 0 },
      { id: 'exp', permissions, isCore: false, sortOrder: 1 },
    ],
  })
  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: options.nestedCoreRule
      ? [
          { ...makeRule('core-root', 'core', '1'), sort_order: 0 },
          { ...makeRule('core-1', 'core', '1.1'), parent_id: 'core-root', sort_order: 0 },
        ]
      : [makeRule('core-1', 'core', '1.1')],
  })
  if (options.failExpansionRules) {
    contentSource.failDraft('exp', 'rules')
  } else {
    contentSource.seedDraftContent({
      moduleId: 'exp',
      rules: [makeRule('exp-1', 'exp', 'E.1')],
    })
  }
}

function mockNestedIndexScopeSystemLoad(): void {
  contentSource.seedServerSystem({
    id: 'sys1',
    config: { global_rule_numbers: false, toc_depth: 0 },
    modules: [
      {
        id: 'core',
        name: 'Core Rules',
        permissions: draftPermissions,
        isCore: true,
        sortOrder: 0,
      },
      {
        id: 'sel',
        name: 'Selected Module',
        permissions: draftPermissions,
        isCore: false,
        sortOrder: 1,
      },
      {
        id: 'inactive',
        name: 'Inactive Module',
        permissions: draftPermissions,
        isCore: false,
        sortOrder: 2,
      },
    ],
  })
  contentSource.seedDraftContent({
    moduleId: 'core',
    rules: [makeRule('core-1', 'core', '1.1')],
    index: [
      makeIndexEntry('idx-core-combat', 'core', 'Combat', null),
      makeIndexEntry(
        'idx-core-fire-root',
        'core',
        'Fire',
        null,
        'Core top-level fire definition.',
      ),
      makeIndexEntry('idx-core-fire', 'core', 'Fire', 'idx-core-combat', 'Core fire definition.'),
    ],
  })
  contentSource.seedDraftContent({
    moduleId: 'sel',
    rules: [makeRule('sel-1', 'sel', 'S.1')],
    index: [
      makeIndexEntry('idx-sel-combat', 'sel', 'Combat', null),
      makeIndexEntry(
        'idx-sel-fire-root',
        'sel',
        'Fire',
        null,
        'Selected top-level fire definition.',
      ),
      makeIndexEntry('idx-sel-fire', 'sel', 'Fire', 'idx-sel-combat', 'Selected fire definition.'),
    ],
  })
  contentSource.seedDraftContent({
    moduleId: 'inactive',
    rules: [
      makeRule('inactive-root', 'inactive', 'X'),
      {
        ...makeRule('inactive-1', 'inactive', 'X.1'),
        parent_id: 'inactive-root',
        title: 'Inactive Rule',
        content: 'Use {{A:Fire}} now.',
      },
    ],
    index: [
      makeIndexEntry('idx-inactive-combat', 'inactive', 'Combat', null),
      makeIndexEntry(
        'idx-inactive-fire-root',
        'inactive',
        'Fire',
        null,
        'Inactive top-level fire definition.',
      ),
      makeIndexEntry(
        'idx-inactive-fire',
        'inactive',
        'Fire',
        'idx-inactive-combat',
        'Inactive fire definition.',
      ),
    ],
  })
}

/**
 * Seed the device's Draft copies for every Module kind. The title map lets a
 * test change the cached copy between the local-first read and the background
 * refresh.
 */
function seedCachedDraft(
  titles: Record<string, string>,
  indexEntries: Record<string, IndexEntry[]> = {},
): void {
  for (const [moduleId, title] of Object.entries(titles)) {
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId,
      items: [sharedRule(`${moduleId}-draft`, { module_id: moduleId, number: 'X.1', title })],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'index',
      moduleId,
      items: indexEntries[moduleId] ?? [],
    })
    contentSource.seedSavedCopy({ source: 'draft', kind: 'game-data', moduleId, items: [] })
  }
}

interface MountedWrapper {
  unmount: () => void
}

const mountedWrappers: MountedWrapper[] = []

async function mountSystemView(
  pinia = createPinia(),
  path = '/systems/sys1',
  membership: Membership | null = makeMembership(),
  attachToBody = false,
  options: {
    realSopSurface?: boolean
    realLeftPanel?: boolean
    realSystemHeader?: boolean
    withGlobalShortcuts?: boolean
    signedIn?: boolean
    errorHandler?: (error: unknown) => void
  } = {},
) {
  setActivePinia(pinia)
  useOnline().online.value = true
  useAuthStore().user = options.signedIn === false ? null : makeUser()
  if (membership) useMembershipStore().setMembership('sys1', membership)

  const router = buildRouter()
  await router.push(path)
  await router.isReady()

  const Root = defineComponent({
    setup() {
      if (options.withGlobalShortcuts) useGlobalShortcuts()
    },
    template: '<router-view />',
  })

  const wrapper = mount(Root, {
    attachTo: attachToBody ? document.body : undefined,
    global: {
      plugins: [pinia, router],
      config: options.errorHandler ? { errorHandler: options.errorHandler } : {},
      stubs: {
        ...dialogStubs(),
        ...(options.realSystemHeader ? {} : { SystemHeader: SystemHeaderStub }),
        ...(options.realLeftPanel ? {} : { LeftPanelContent: true }),
        VersionStatusBadge: true,
        ...(options.realSopSurface ? {} : { SopSurface: true }),
      },
    },
  })

  await flushPromises()
  mountedWrappers.push(wrapper)
  return wrapper
}

function resetSystemMocks(): void {
  localStorage.clear()
  contentSource.reset()
  useOnline().online.value = true
}

function styleWidth(target: HTMLElement | { element: Element }): string {
  const element = target instanceof HTMLElement ? target : target.element
  return (element as HTMLElement).style.width
}

describe('SystemView content loading', () => {
  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    resetSystemMocks()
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

  it('opens a readable inactive Module rule and limits acronym hits to the selected Index scope', async () => {
    mockNestedIndexScopeSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(
      pinia,
      '/systems/sys1/rule/inactive-1',
      {
        ...makeMembership(),
        config: { selected_module_id: 'sel' },
      },
      true,
    )
    const contentStore = useContentStore()

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core', 'sel'])
    expect(contentStore.readableModules.map((m) => m.id)).toEqual(['core', 'sel', 'inactive'])
    expect(contentStore.rulesById.get('inactive-1')?.module_id).toBe('inactive')
    expect(wrapper.text()).toContain('Inactive Rule')

    const acronym = wrapper.find('[data-acronym-term="Fire"]')
    expect(acronym.exists()).toBe(true)

    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))

    try {
      acronym.element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      vi.advanceTimersByTime(150)
      await nextTick()

      const content = useInteractionStore().popupState.content
      expect(content?.type).toBe('acronym')
      if (content?.type !== 'acronym') throw new Error('expected acronym popup')
      expect(content.entries.map((entry) => entry.id)).toEqual([
        'idx-core-fire-root',
        'idx-sel-fire-root',
      ])

      const popup = mount(RulePopupOverlay, {
        global: { plugins: [pinia], stubs: { Teleport: true } },
      })
      await nextTick()

      expect(popup.text()).toContain('Core top-level fire definition.')
      expect(popup.text()).toContain('Selected top-level fire definition.')
      expect(popup.text()).not.toContain('Inactive top-level fire definition.')
      expect(popup.text()).not.toContain('Core fire definition.')
      expect(popup.text()).not.toContain('Selected fire definition.')
      expect(popup.text()).toContain('Core Rules')
      expect(popup.text()).toContain('Selected Module')
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }

    const index = mount(IndexTab, { global: { plugins: [pinia] } })
    const cButton = index.findAll('button').find((button) => button.text() === 'C')
    expect(cButton).toBeDefined()
    await cButton!.trigger('click')

    const roots = index.findAllComponents(IndexEntryResult)
    expect(roots).toHaveLength(2)
    expect(index.text()).toContain('Core Rules')
    expect(index.text()).toContain('Selected Module')
    expect(index.text()).not.toContain('Inactive Module')

    for (const root of roots) {
      await root.find('button').trigger('click')
    }

    expect(index.text()).toContain('Core fire definition.')
    expect(index.text()).toContain('Selected fire definition.')
    expect(index.text()).not.toContain('Inactive fire definition.')

    index.unmount()
    wrapper.unmount()
    document.body.replaceChildren()
  })

  it('keeps an open Draft editor and unsaved input through disconnect and reconnect', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0, nestedCoreRule: true })
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    const textarea = wrapper.find('#rule-content')
    expect(textarea.exists()).toBe(true)
    await textarea.setValue('Unsaved offline edit')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    online.online.value = false
    await flushPromises()

    expect(contentStore.draftSessionActive).toBe(true)
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(useSystemStore().currentSystem?.id).toBe('sys1')
    expect(router.currentRoute.value.params['ruleId']).toBe('core-1')
    expect(contentValue()).toBe('Unsaved offline edit')
    expect(wrapper.text()).toContain('Your changes are kept in this window')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(contentSource.writes('put')).toHaveLength(0)
    expect(contentValue()).toBe('Unsaved offline edit')

    contentSource.respondTo('put', '/systems/sys1/modules/core/rules/core-1', {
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

    expect(contentSource.writes('put')).toHaveLength(1)
    expect(contentSource.writes('put')[0]?.body).toMatchObject({
      content: 'Unsaved offline edit',
    })
    vi.unstubAllGlobals()
  })

  it('reports a failed Draft save without closing the editor or claiming success', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0, nestedCoreRule: true })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const ruleBefore = contentStore.rulesById.get('core-1')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('This save must not succeed')
    contentSource.respondTo('put', '/systems/sys1/modules/core/rules/core-1', {
      ok: false,
      errors: { content: ['The server rejected this save.'] },
    })

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(contentSource.writes('put')).toHaveLength(1)
    expect(wrapper.find('#rule-content').exists()).toBe(true)
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'This save must not succeed',
    )
    expect(wrapper.text()).toContain('The server rejected this save.')
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)

    await flushPromises()
    expect(contentSource.writes('put')).toHaveLength(1)
  })

  it('caches Draft content for every readable Module, including an inactive one', async () => {
    mockSystemLoad({ editor: true })
    const wrapper = await mountSystemView()

    await vi.waitFor(() => {
      expect(contentSource.draftSyncCalls).toHaveLength(1)
    })
    expect(contentSource.draftSyncCalls[0]).toMatchObject({
      systemId: 'sys1',
      moduleIds: ['core', 'exp'],
    })
    expect(contentSource.draftSyncCalls[0]?.signal).toBeInstanceOf(AbortSignal)
    expect(contentSource.syncCalls[0]).toMatchObject({ systemId: 'sys1', targets: [] })
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('opens an inactive Module’s Draft Rule from the cached copy while the network stalls', async () => {
    mockSystemLoad({ editor: true })
    seedCachedDraft({ core: 'Cached Core Draft', exp: 'Cached Inactive Draft' })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/exp-draft')
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.rulesByModule['core']?.[0]?.title).toBe('Cached Core Draft')
    expect(contentStore.rulesByModule['exp']?.[0]?.title).toBe('Cached Inactive Draft')
    const contentRequests = contentSource.calls.apiGet
      .map((call) => call.url)
      .filter((url) => /modules\/[^/]+\/(rules|index-entries)$/.test(url))
    expect(contentRequests).toEqual([])
  })

  it('applies a background Draft update in place without switching source', async () => {
    mockSystemLoad({ editor: true })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId: 'core',
      items: [{ ...makeRule('core-draft', 'core', '1.1'), title: 'Cached Draft' }],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'index',
      moduleId: 'core',
      items: [],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'game-data',
      moduleId: 'core',
      items: [],
    })
    contentSource.seedDraftSyncOutcome('pinned', {
      onSync: () => {
        contentSource.seedSavedCopy({
          source: 'draft',
          kind: 'rules',
          moduleId: 'core',
          items: [{ ...makeRule('core-draft', 'core', '1.1'), title: 'Updated Draft' }],
        })
      },
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-draft')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-draft')?.title).toBe('Updated Draft')
    })
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(wrapper.text()).not.toContain('Rule not found.')
  })

  it('keeps the cached Draft copy and reports a failed background Draft refresh', async () => {
    mockSystemLoad({ editor: true })
    seedCachedDraft({ core: 'Saved Draft' })
    contentSource.seedDraftSyncOutcome('request-failed')

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-draft')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('Could not update the offline copy')
    expect(contentStore.rulesById.get('core-draft')?.title).toBe('Saved Draft')
    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(wrapper.text()).not.toContain('Rule not found.')
  })

  it('recovers a failed module load from Retry without clearing open editor input', async () => {
    mockSystemLoad({ editor: true, tocDepth: 0, nestedCoreRule: true })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('Keep this while retrying')
    const contentValue = (): string =>
      (wrapper.find('#rule-content').element as HTMLTextAreaElement).value

    await contentSource.clearLoadedKind('core', 'index')
    contentSource.failDraft('core', 'index')
    await contentStore.fetchIndexEntries('sys1', 'core')
    await nextTick()
    expect(contentStore.hasContentLoadFailures).toBe(true)

    contentSource.recoverDraft('core', 'index')
    await wrapper.find('[data-test="content-load-error"] button').trigger('click')
    await flushPromises()

    expect(contentStore.indexEntriesByModule['core']).toEqual([])
    expect(contentStore.hasContentLoadFailures).toBe(false)
    expect(contentValue()).toBe('Keep this while retrying')
    expect(useReaderSessionStore().loading).toBe(false)
  })

  it('reports an unexpected retry failure to the global handler', async () => {
    const onError = vi.fn()
    mockSystemLoad({ failExpansionRules: true })
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      errorHandler: onError,
    })
    const entry = useReaderEntryStore()
    const failure = { type: 'network', message: 'Offline' }
    const enter = vi.spyOn(entry, 'enter').mockRejectedValueOnce(failure)

    onError.mockClear()
    await wrapper.find('[data-test="content-load-error"] button').trigger('click')
    await flushPromises()

    expect(enter).toHaveBeenCalledWith('sys1', { retry: true })
    expect(onError).toHaveBeenCalledWith(failure, expect.anything(), expect.anything())
  })

  it('keeps the reader blocked while same-system re-entry loads are pending', async () => {
    mockSystemLoad()
    const pinia = createPinia()
    const first = await mountSystemView(pinia)
    first.unmount()

    const contentStore = useContentStore()
    await contentSource.clearLoadedContent()
    const deferred = contentSource.deferGet('/systems/sys1/modules/exp/rules')

    const second = await mountSystemView(pinia)
    await nextTick()

    expect(second.text()).toContain('Loading…')
    expect(deferred.pending).toHaveLength(1)

    deferred.resolve(0, {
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

  it('lets a signed-out guest read a cached system, including an inactive module, without server calls or downloads', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
        {
          id: 'inactive',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': true },
        },
      ],
    })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'inactive', versionId: 'v-inactive' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [makeRule('core-1', 'core', '1.1')],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'inactive',
      versionId: 'v-inactive',
      items: [makeRule('inactive-1', 'inactive', 'X.1')],
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      signedIn: false,
    })
    const contentStore = useContentStore()

    expect(useAuthStore().user).toBeNull()
    expect(contentStore.localReader).toBe(true)
    expect(contentStore.readOnly).toBe(true)
    expect(contentSource.calls.apiGet).toHaveLength(0)
    expect(contentSource.syncCalls).toHaveLength(0)
    expect(contentSource.draftSyncCalls).toHaveLength(0)
    expect(contentStore.rulesByModule['core']?.[0]?.id).toBe('core-1')
    expect(contentStore.rulesByModule['inactive']?.[0]?.id).toBe('inactive-1')
    expect(contentStore.ruleReferenceState('X.1', { moduleSlug: 'inactive' })).toBe('inactive')
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('surfaces a failed automatic cache update without hiding readable content', async () => {
    mockSystemLoad()
    contentSource.seedSyncOutcome(
      new Error('Not enough storage space to cache this system offline.'),
    )

    const wrapper = await mountSystemView()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('Not enough storage space')
    expect(wrapper.text()).toContain('Rule 1.1')
  })

  it('reports a failed first online visit without leaving the reader loading', async () => {
    contentSource.respondTo('get', '/systems/sys1/manifest', { ok: false, errors: {} })

    const wrapper = await mountSystemView()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(true)
    expect(contentSource.syncCalls).toHaveLength(0)
  })

  it('opens a complete device copy immediately while the server check is stalled', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
        {
          id: 'inactive',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': true },
        },
      ],
    })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'inactive', versionId: 'v-inactive' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [makeRule('core-1', 'core', '1.1')],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'inactive',
      versionId: 'v-inactive',
      items: [makeRule('inactive-1', 'inactive', 'X.1')],
    })
    for (const [moduleId, versionId] of [
      ['core', 'v-core'],
      ['inactive', 'v-inactive'],
    ] as const) {
      contentSource.seedSavedCopy({
        source: 'release',
        kind: 'index',
        moduleId,
        versionId,
        items: [],
      })
      contentSource.seedSavedCopy({
        source: 'release',
        kind: 'game-data',
        moduleId,
        versionId,
        items: [],
      })
    }
    contentSource.deferGet('/systems/sys1')
    contentSource.deferGet('/systems/sys1/modules')
    contentSource.deferGet('/systems/sys1/manifest')

    const wrapper = await mountSystemView()
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.text()).toContain('Rule 1.1')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.id)).toEqual(['core-1'])
    expect(contentStore.rulesByModule['inactive']?.map((rule) => rule.id)).toEqual(['inactive-1'])
    expect(contentStore.ruleReferenceState('X.1', { moduleSlug: 'inactive' })).toBe('inactive')
    expect(wrapper.find('[data-test="device-copy-stale"]').text()).toContain('saved on this device')
    expect(contentSource.syncCalls).toHaveLength(0)
    expect(wrapper.find('[data-test="content-load-error"]').exists()).toBe(false)
  })

  it('keeps a locally opened Released Rule in Release when delayed server permissions grant Draft', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v-core' })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Released Rule' }],
    })

    const editorCore = makeModule('core', true, 0, true)
    editorCore.permissions = {
      ...editorCore.permissions,
      'content.view_released': true,
    }
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: editorCore.permissions, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v-core' })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Draft Rule' }],
    })
    const deferred = contentSource.deferGet('/systems/sys1/modules')

    await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.contentModeFor('core')).toBe('release')

    deferred.resolve(0, { ok: true, data: { data: [editorCore] } })
    await flushPromises()

    expect(contentStore.permissionsFor('core')?.['content.edit']).toBe(true)
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.contentModeFor('core')).toBe('release')

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.contentModeFor('core')).toBe('draft')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Draft Rule')
  })

  it('keeps an open Draft editor input through a Draft/Release source switch', async () => {
    contentSource.seedCachedSystem({
      modules: [
        {
          id: 'core',
          isCore: true,
          sortOrder: 0,
          permissions: { 'content.view_draft': true, 'content.view_released': true },
        },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v-core' })
    for (const kind of ['rules', 'index', 'game-data'] as const) {
      contentSource.seedSavedCopy({
        source: 'release',
        kind,
        moduleId: 'core',
        versionId: 'v-core',
        items:
          kind === 'rules'
            ? [
                makeRule('core-root', 'core', '1'),
                {
                  ...makeRule('core-1', 'core', '1.1'),
                  parent_id: 'core-root',
                  title: 'Released Rule',
                },
              ]
            : [],
      })
    }
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'rules',
      moduleId: 'core',
      items: [
        makeRule('core-root', 'core', '1'),
        { ...makeRule('core-1', 'core', '1.1'), parent_id: 'core-root', title: 'Draft Rule' },
      ],
    })
    contentSource.seedSavedCopy({ source: 'draft', kind: 'index', moduleId: 'core', items: [] })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'game-data',
      moduleId: 'core',
      items: [],
    })
    const core = makeModule('core', true, 0, true)
    core.permissions = {
      ...core.permissions,
      'content.view_draft': true,
      'content.view_released': true,
    }
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false, toc_depth: 0 },
      modules: [
        { id: 'core', permissions: core.permissions, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v-core' })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [
        makeRule('core-root', 'core', '1'),
        { ...makeRule('core-1', 'core', '1.1'), parent_id: 'core-root', title: 'Draft Rule' },
      ],
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Draft Rule')

    await wrapper.find('button[title="Edit rule"]').trigger('click')
    await wrapper.find('#rule-content').setValue('Unsaved source-switch edit')

    await contentStore.switchViewMode('release')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Released Rule')
    expect(wrapper.find('#rule-content').exists()).toBe(true)
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'Unsaved source-switch edit',
    )

    await contentStore.switchViewMode('draft')
    await flushPromises()

    expect(contentStore.effectiveViewMode).toBe('draft')
    expect((wrapper.find('#rule-content').element as HTMLTextAreaElement).value).toBe(
      'Unsaved source-switch edit',
    )
  })

  it('renders the device copy immediately and treats an absent device-only kind as a load failure', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'exp', versionId: 'v-exp' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [{ ...makeRule('core-1', 'core', '1.1'), content: 'See {{L:exp:E.1}}.' }],
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v-core' })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    expect(wrapper.text()).not.toContain('Loading…')
    expect(contentStore.rulesByModule['core']?.map((rule) => rule.id)).toEqual(['core-1'])
    expect(contentStore.hasContentLoadFailures).toBe(true)
    expect(contentStore.ruleReferenceState('E.1', { moduleSlug: 'exp' })).toBe('error')
    expect(contentSource.releasedReads()).toBe(0)
    expect(useSystemStore().isDeviceOnlyModule('exp')).toBe(true)
  })

  it('keeps System B and its Rule when a delayed System A response resolves', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'a-core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'a-core', versionId: 'v-a-core' })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'a-core',
      versionId: 'v-a-core',
      items: [makeRule('a-1', 'a-core', 'A.1')],
    })

    const aCore = makeReleaseModule('a-core', true, 0)
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'a-core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedServerSystem({
      id: 'sys2',
      config: { global_rule_numbers: false },
      modules: [{ id: 'b-core', permissions: draftPermissions, isCore: true, sortOrder: 0 }],
    })
    contentSource.seedDraftContent({
      systemId: 'sys2',
      moduleId: 'b-core',
      rules: [makeRule('b-1', 'b-core', 'B.1')],
    })
    const deferred = contentSource.deferGet('/systems/sys1/modules')

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/a-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>

    expect(contentStore.rulesById.get('a-1')?.title).toBe('Rule A.1')

    await router.push('/systems/sys2/rule/b-1')
    await flushPromises()

    const pendingCall = contentSource.calls.apiGet.find(
      (call) => call.url === '/systems/sys1/modules',
    )
    expect(pendingCall?.config?.signal?.aborted).toBe(true)
    expect(useReaderSessionStore().loading).toBe(false)
    expect(systemStore.currentSystem?.id).toBe('sys2')
    expect(contentStore.rulesById.get('b-1')?.title).toBe('Rule B.1')
    expect(contentStore.rulesById.has('a-1')).toBe(false)

    deferred.resolve(0, { ok: true, data: { data: [aCore] } })
    await flushPromises()
    await nextTick()

    expect(systemStore.currentSystem?.id).toBe('sys2')
    expect(systemStore.modules.map((module) => module.id)).toEqual(['b-core'])
    expect(contentStore.rulesById.get('b-1')?.title).toBe('Rule B.1')
    expect(contentStore.rulesById.has('a-1')).toBe(false)
    expect(router.currentRoute.value.params['systemId']).toBe('sys2')
    expect(router.currentRoute.value.params['ruleId']).toBe('b-1')
  })

  it('discards a delayed System entry after the reader unmounts', async () => {
    const deferredSystem = contentSource.deferGet('/systems/sys1')
    const deferredModules = contentSource.deferGet('/systems/sys1/modules')

    const wrapper = await mountSystemView(createPinia())
    const systemStore = useSystemStore()

    expect(wrapper.text()).toContain('Loading…')
    expect(systemStore.currentSystem).toBeNull()

    wrapper.unmount()
    deferredSystem.resolve(0, { ok: true, data: { data: makeSystem('sys1') } })
    deferredModules.resolve(0, { ok: true, data: { data: [makeModule('core', true, 0)] } })
    await flushPromises()

    expect(systemStore.currentSystem).toBeNull()
    expect(systemStore.modulesBySystem['sys1']).toBeUndefined()
  })

  it('discards a delayed proofreading status after the reader unmounts', async () => {
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        {
          id: 'core',
          permissions: { ...draftPermissions, 'content.proofread': true },
          isCore: true,
          sortOrder: 0,
        },
      ],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [makeRule('core-1', 'core', '1.1')],
    })
    const deferred = contentSource.deferGet('/systems/sys1/proofreads')

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const proofreadStore = useProofreadStore()

    expect(deferred.pending).toHaveLength(1)
    expect(proofreadStore.threshold).toBe(3)

    wrapper.unmount()
    deferred.resolve(0, {
      ok: true,
      data: {
        data: {
          threshold: 99,
          proofreads: { 'core-1': { count: 99, me: true } },
        },
      },
    })
    await flushPromises()
    await nextTick()

    expect(proofreadStore.threshold).toBe(3)
    expect(proofreadStore.statusMap).toEqual({})
  })

  it('does not check versions or refresh content when the browser reconnects', async () => {
    mockSystemLoad()
    await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()
    const online = useOnline()

    await vi.waitFor(() => {
      expect(contentSource.syncCalls.length).toBeGreaterThan(0)
    })
    const getCalls = contentSource.calls.apiGet.length
    const syncCalls = contentSource.syncCalls.length
    const ruleBefore = contentStore.rulesById.get('core-1')

    online.online.value = false
    await flushPromises()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    await nextTick()

    expect(useOnline().offline.value).toBe(false)
    expect(contentSource.calls.apiGet.length).toBe(getCalls)
    expect(contentSource.syncCalls.length).toBe(syncCalls)
    expect(contentStore.rulesById.get('core-1')).toBe(ruleBefore)
    expect(contentStore.effectiveViewMode).toBe('draft')
    vi.unstubAllGlobals()
  })

  it('applies a newly released version in the background without closing the open Rule', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v1', revision: 0 })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v1',
      items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Old Rule' }],
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v2', versionString: '2.0' })
    contentSource.seedSyncOutcome('pinned', {
      onSync: () => {
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId: 'core',
          versionId: 'v2',
          items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'New Rule' }],
        })
      },
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-1')?.title).toBe('New Rule')
    })
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.effectiveViewMode).toBe('release')
    expect(contentSource.syncCalls[0]).toMatchObject({
      systemId: 'sys1',
      targets: [{ moduleId: 'core', versionId: 'v2', revision: 0 }],
    })
    expect(contentSource.syncCalls[0]?.signal).toBeInstanceOf(AbortSignal)
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(false)
  })

  it('detects a Back-edit that keeps the same version but bumps the revision', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v1', revision: 0 })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v1',
      items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Old Rule' }],
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v1', revision: 1 })
    contentSource.seedSyncOutcome('pinned', {
      onSync: () => {
        contentSource.seedSavedCopy({
          source: 'release',
          kind: 'rules',
          moduleId: 'core',
          versionId: 'v1',
          items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Corrected Rule' }],
        })
      },
    })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(contentStore.rulesById.get('core-1')?.title).toBe('Corrected Rule')
    })
    expect(wrapper.text()).toContain('1.1')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Corrected Rule')
    expect(contentSource.syncCalls[0]).toMatchObject({
      systemId: 'sys1',
      targets: [{ moduleId: 'core', versionId: 'v1', revision: 1 }],
    })
    expect(contentSource.syncCalls[0]?.signal).toBeInstanceOf(AbortSignal)
  })

  it('keeps the device copy readable and reports a failed background refresh', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest({ moduleId: 'core', versionId: 'v1', revision: 0 })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v1',
      items: [{ ...makeRule('core-1', 'core', '1.1'), title: 'Saved Rule' }],
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
      ],
    })
    contentSource.seedManifest({ moduleId: 'core', versionId: 'v2', versionString: '2.0' })
    contentSource.seedSyncOutcome(
      new Error('Not enough storage space to cache this system offline.'),
    )

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/core-1')
    const contentStore = useContentStore()

    await vi.waitFor(() => {
      expect(wrapper.find('[data-test="offline-cache-error"]').exists()).toBe(true)
    })
    expect(wrapper.text()).toContain('1.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.rulesById.get('core-1')?.title).toBe('Saved Rule')
    expect(contentStore.ruleReferenceState('1.1', { moduleId: 'core' })).toBe('active')
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(true)
  })

  it('keeps every cached Module readable when the server now denies the whole System', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
        {
          id: 'inactive',
          isCore: false,
          sortOrder: 1,
          permissions: { 'content.view_released': true },
        },
      ],
    })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'inactive', versionId: 'v-inactive' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [makeRule('core-1', 'core', '1.1')],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'inactive',
      versionId: 'v-inactive',
      items: [makeRule('inactive-1', 'inactive', 'X.1')],
    })
    contentSource.respondTo('get', '/systems/sys1/manifest', { ok: false, errors: {} })

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/inactive-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()

    await vi.waitFor(() => {
      expect(systemStore.isDeviceOnlyModule('inactive')).toBe(true)
    })
    expect(wrapper.text()).not.toContain('Loading…')
    expect(wrapper.text()).toContain('X.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.rulesByModule['inactive']?.map((rule) => rule.id)).toEqual(['inactive-1'])
    expect(contentStore.permissionsFor('inactive')?.['content.edit']).toBe(false)
    expect(systemStore.currentSystem?.permissions['system.manage']).toBe(false)
    expect(wrapper.find('[data-test="device-copy-stale"]').exists()).toBe(true)
  })

  it('keeps a Module readable when the server now denies only that Module', async () => {
    contentSource.seedCachedSystem({
      modules: [
        { id: 'core', isCore: true, sortOrder: 0, permissions: { 'content.view_released': true } },
        { id: 'exp', isCore: false, sortOrder: 1, permissions: { 'content.view_released': true } },
      ],
    })
    contentSource.seedCachedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'exp', versionId: 'v-exp' },
    ])
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'core',
      versionId: 'v-core',
      items: [makeRule('core-1', 'core', '1.1')],
    })
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'rules',
      moduleId: 'exp',
      versionId: 'v-exp',
      items: [makeRule('exp-1', 'exp', 'E.1')],
    })
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: false },
      modules: [
        { id: 'core', permissions: { 'content.view_released': true }, isCore: true, sortOrder: 0 },
        {
          id: 'exp',
          permissions: { 'content.view_draft': false, 'content.view_released': false },
          isCore: false,
          sortOrder: 1,
        },
      ],
    })
    contentSource.seedManifest([
      { moduleId: 'core', versionId: 'v-core' },
      { moduleId: 'exp', versionId: 'v-exp' },
    ])

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1/rule/exp-1')
    const contentStore = useContentStore()
    const systemStore = useSystemStore()

    await vi.waitFor(() => {
      expect(systemStore.isDeviceOnlyModule('exp')).toBe(true)
    })
    expect(wrapper.text()).toContain('E.1')
    expect(wrapper.text()).not.toContain('Rule not found.')
    expect(contentStore.canFetchReleased('exp')).toBe(false)
    expect(contentStore.permissionsFor('exp')?.['content.edit']).toBe(false)
    expect(contentSource.syncCalls[0]).toMatchObject({
      systemId: 'sys1',
      targets: [{ moduleId: 'core', versionId: 'v-core', revision: 0 }],
    })
    expect(contentSource.syncCalls[0]?.signal).toBeInstanceOf(AbortSignal)
  })

  it('does not poll for new versions after the initial background check', async () => {
    mockSystemLoad()
    await mountSystemView()
    await vi.waitFor(() => {
      expect(contentSource.syncCalls.length).toBeGreaterThan(0)
    })

    const getCalls = contentSource.calls.apiGet.length
    const syncCalls = contentSource.syncCalls.length
    await new Promise((resolve) => setTimeout(resolve, 30))

    expect(contentSource.calls.apiGet.length).toBe(getCalls)
    expect(contentSource.syncCalls.length).toBe(syncCalls)
  })

  it('hides the toolbar SOP button when the active Modules provide no SOP', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSystemHeader: true,
    })

    expect(wrapper.find('[data-test="sop-toolbar-button"]').exists()).toBe(false)
  })

  it('prefers the selected Module SOP over the Core SOP and shows its record name', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeSopDatum(
          'core-sop',
          'core',
          'Core Sequence',
          makeSopContent('CORE', 'Core step.'),
        ),
      ],
    })
    contentSource.seedDraftContent({
      moduleId: 'exp',
      gameData: [
        makeSopDatum(
          'exp-sop',
          'exp',
          'Module Sequence',
          makeSopContent('MODULE', 'Module step.'),
        ),
      ],
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      { ...makeMembership(), config: { selected_module_id: 'exp' } },
      false,
      { realSopSurface: true },
    )

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="sop-panel-title"]').text()).toBe('Module Sequence')
    expect(panel.text()).toContain('MODULE PHASE')
    expect(panel.text()).not.toContain('CORE PHASE')
  })

  it('falls back to the Core SOP when the selected Module has none', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeSopDatum(
          'core-sop',
          'core',
          'Core Sequence',
          makeSopContent('CORE', 'Core step.'),
        ),
      ],
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      { ...makeMembership(), config: { selected_module_id: 'exp' } },
      false,
      { realSopSurface: true },
    )

    expect(wrapper.find('[data-test="sop-toolbar-button"]').exists()).toBe(true)
    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="sop-panel-title"]').text()).toBe('Core Sequence')
    expect(panel.text()).toContain('CORE PHASE')
  })

  it('opens and closes the real SOP panel from the toolbar', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-panel-title"]').text()).toBe('Portable Sequence of Play')
    expect(wrapper.find('[data-sop-search]').exists()).toBe(true)
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Rule 1.1')

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
  })

  it('highlights the toolbar button while the real SOP is open and toggles closed on a second click', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSystemHeader: true,
      realSopSurface: true,
    })
    const button = () => wrapper.find('[data-test="sop-toolbar-button"]')

    expect(button().attributes('aria-pressed')).toBe('false')

    await button().trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(button().attributes('aria-pressed')).toBe('true')
    expect(button().classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))

    await button().trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(button().attributes('aria-pressed')).toBe('false')
    expect(button().classes()).not.toContain('bg-muted')
  })

  it('opens the real SOP as a full-screen modal on narrow screens and closes it', async () => {
    installViewportMatchMedia(1200)
    mockSystemLoad()
    seedSop('core', 'Narrow Sequence')
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const modal = wrapper.find('[data-test="sop-modal"]')
    expect(modal.exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(modal.find('[data-test="sop-panel-title"]').text()).toBe('Narrow Sequence')

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('retains SOP search and expanded sections across close and reopen', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Retained Sequence')
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    await wrapper.find('[data-sop-section="pre-game"]').trigger('click')
    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')
    vi.useFakeTimers()
    try {
      await wrapper.find('[data-sop-search]').setValue('Rally')
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
      await nextTick()
    } finally {
      vi.useRealTimers()
    }

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const search = wrapper.find('[data-sop-search]')
    expect((search.element as HTMLInputElement).value).toBe('Rally')
    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'true',
    )

    vi.useFakeTimers()
    try {
      await search.setValue('')
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
      await nextTick()
    } finally {
      vi.useRealTimers()
    }
    expect(wrapper.find('[data-sop-section="pre-game"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'true',
    )
  })

  it('starts a fresh session with collapsed SOP state', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Fresh Sequence')

    const first = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })
    await first.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()
    await first.find('[data-sop-section="phase:0"]').trigger('click')
    await first.find('[data-sop-search]').setValue('Rally')
    first.unmount()
    mountedWrappers.splice(0)

    const second = await mountSystemView(createPinia(), '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })
    await second.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    expect((second.find('[data-sop-search]').element as HTMLInputElement).value).toBe('')
    expect(second.find('[data-sop-section="phase:0"]').attributes('aria-expanded')).toBe(
      'false',
    )
  })

  it('initializes SOP preferences from membership and saves the explicit payload through the adapter', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeSopDatum('core-sop', 'core', 'Preference Sequence', preferenceSopContent),
      ],
    })
    const membership: Membership = {
      ...makeMembership(),
      config: { selected_module_id: null, sop: { hidden_topics: ['night'] } },
    }
    const updatedConfig = {
      selected_module_id: null,
      sop: { hidden_topics: [] },
    }
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: { data: { ...membership, config: updatedConfig } },
    })
    mockToastSuccess.mockReset()

    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', membership, false, {
      realSopSurface: true,
    })
    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')

    expect(wrapper.text()).not.toContain('Night only.')
    expect(wrapper.find('[data-sop-nested-list="inline"]').exists()).toBe(true)

    await wrapper.find('[data-sop-settings-trigger]').trigger('click')
    expect(
      (wrapper.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(false)

    await wrapper.find('[data-sop-topic-checkbox="night"]').setValue(true)
    expect(wrapper.text()).toContain('Night only.')

    await wrapper.find('[data-sop-save]').trigger('click')
    await flushPromises()

    const patches = contentSource.calls.apiWrite.filter((call) => call.method === 'patch')
    expect(patches).toHaveLength(1)
    expect(patches[0]!.url).toBe('/me/memberships/sys1')
    expect(patches[0]!.body).toEqual({
      config: { sop: { hidden_topics: [] } },
    })
    expect(useMembershipStore().membership?.config).toMatchObject(updatedConfig)
    expect(mockToastSuccess).toHaveBeenCalledTimes(1)
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('resets SOP topics to the last saved state without issuing a membership PATCH', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeSopDatum('core-sop', 'core', 'Preference Sequence', preferenceSopContent),
      ],
    })
    const membership: Membership = {
      ...makeMembership(),
      config: { selected_module_id: null, sop: { hidden_topics: ['night'] } },
    }
    const wrapper = await mountSystemView(createPinia(), '/systems/sys1', membership, false, {
      realSopSurface: true,
    })
    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-sop-section="phase:0"]').trigger('click')
    await wrapper.find('[data-sop-settings-trigger]').trigger('click')

    expect(wrapper.text()).not.toContain('Night only.')
    await wrapper.find('[data-sop-topic-checkbox="night"]').setValue(true)
    expect(wrapper.text()).toContain('Night only.')

    await wrapper.find('[data-sop-reset]').trigger('click')
    await nextTick()

    expect(wrapper.text()).not.toContain('Night only.')
    expect(
      (wrapper.find('[data-sop-topic-checkbox="night"]').element as HTMLInputElement).checked,
    ).toBe(false)
    expect(wrapper.find('[data-sop-nested-list="inline"]').exists()).toBe(true)
    expect(contentSource.calls.apiWrite.filter((call) => call.method === 'patch')).toHaveLength(0)
  })

  it('disables SOP Reset and Save while offline', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSopSurface: true },
    )
    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-sop-settings-trigger]').trigger('click')

    const online = useOnline()
    online.online.value = false
    await nextTick()

    expect(wrapper.find('[data-sop-reset]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-sop-save]').attributes('disabled')).toBeDefined()
    online.online.value = true
  })

  it('keeps the docked SOP surface in the reader flex row and preserves reader state and scroll', async () => {
    const viewport = installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1/rule/exp-1',
      { ...makeMembership(), config: { selected_module_id: 'exp' } },
      false,
      { realSopSurface: true },
    )
    const contentStore = useContentStore()
    const panelStore = useLeftPanelStore()
    panelStore.activeTab = 'index'
    panelStore.expandedModuleIds.add('core')
    panelStore.expandedRuleIds.add('exp-1')
    panelStore.open = true

    const reader = wrapper.find('[data-test="reader-area"]')
    const scrollElement = wrapper.find('[data-test="rule-scroll"]').element as HTMLElement
    scrollElement.scrollTop = 420

    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesById.get('exp-1')?.title).toBe('Rule E.1')
    expect(reader.text()).toContain('E.1')
    expect(scrollElement.scrollTop).toBe(420)

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="sop-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.element.parentElement).toBe(reader.element.parentElement)
    expect(panel.element.parentElement?.getAttribute('class')).toContain('flex')
    expect(wrapper.find('[data-test="rule-scroll"]').element).toBe(scrollElement)
    expect(scrollElement.scrollTop).toBe(420)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(contentStore.rulesById.get('exp-1')?.title).toBe('Rule E.1')
    expect(panelStore.activeTab).toBe('index')
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)
    expect(panelStore.expandedRuleIds.has('exp-1')).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(viewport.queries).toContain('(width > 1500px)')

    await wrapper.find('[data-test="sop-panel-close"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="rule-scroll"]').element).toBe(scrollElement)
    expect(scrollElement.scrollTop).toBe(420)
    expect(contentStore.selectedModuleId).toBe('exp')
    expect(panelStore.activeTab).toBe('index')
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)
  })
})

describe('SystemView — Terrain Effects Chart tool', () => {
  beforeEach(() => {
    resetSystemMocks()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  it('shows the ASL toolbar button and opens and closes the TEC surface', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    const panelStore = useGameDataPanelStore()
    const button = () => wrapper.find('[data-test="terrain-chart-toolbar-button"]')

    expect(button().exists()).toBe(true)
    await button().trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="terrain-chart-panel"]')
    expect(panel.exists()).toBe(true)
    const title = panel.find('[data-test="terrain-chart-panel-title"]')
    expect(title.text()).toBe('TEC')
    expect(title.attributes('title')).toBe('Terrain Effects Chart')
    expect(title.attributes('aria-label')).toBe('Terrain Effects Chart')
    expect(panel.find('[data-test="terrain-chart-search"]').exists()).toBe(true)
    expect(panel.findAll('[data-test="terrain-chart-row"]')).toHaveLength(52)
    expect(panel.find('table').exists()).toBe(false)
    expect(panelStore.terrainChartOpen).toBe(true)
    expect(button().attributes('aria-pressed')).toBe('true')

    await panel.find('[data-test="terrain-chart-panel-close"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="terrain-chart-panel"]').exists()).toBe(false)
    expect(panelStore.terrainChartOpen).toBe(false)
  })

  it('does not show the TEC button or mount the surface for non-ASL systems', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )

    expect(wrapper.find('[data-test="terrain-chart-toolbar-button"]').exists()).toBe(false)
    useGameDataPanelStore().openTerrainChart()
    await nextTick()
    expect(wrapper.find('[data-test="terrain-chart-panel"]').exists()).toBe(false)
  })

  it('closes the TEC tool and resets its session state on System switch', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    contentSource.seedServerSystem({
      id: 'sys2',
      slug: 'other',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', permissions: draftPermissions, isCore: true, sortOrder: 0 }],
    })
    contentSource.seedDraftContent({
      systemId: 'sys2',
      moduleId: 'core',
      rules: [makeRule('core-2', 'core', '2.1')],
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    const store = useTerrainChartStore()
    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    store.setSearchQuery('woods')
    await nextTick()
    expect(store.selectedRowId).toBe('g-dense-jungle')
    expect(store.revealChartOverrides).toContain('G')
    expect(store.searchQuery).toBe('woods')

    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>
    await router.push('/systems/sys2')
    await flushPromises()
    await nextTick()

    expect(useSystemStore().currentSystem?.slug).toBe('other')
    expect(useGameDataPanelStore().terrainChartOpen).toBe(false)
    expect(store.searchQuery).toBe('')
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
    expect(wrapper.find('[data-test="terrain-chart-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="terrain-chart-toolbar-button"]').exists()).toBe(false)
  })

  it('closes the TEC tool and resets its session state on unmount', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    const store = useTerrainChartStore()
    store.setTargetRow('g-dense-jungle')
    await nextTick()
    await flushPromises()
    store.setSearchQuery('jungle')
    await nextTick()
    expect(store.searchQuery).toBe('jungle')
    expect(store.selectedRowId).toBe('g-dense-jungle')

    wrapper.unmount()
    mountedWrappers.splice(0)

    expect(useGameDataPanelStore().terrainChartOpen).toBe(false)
    expect(store.searchQuery).toBe('')
    expect(store.selectedRowId).toBeNull()
    expect(store.revealChartOverrides).toEqual([])
  })

  it('loads TEC preferences from membership and updates the device copy without patching', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const membership: Membership = {
      ...makeMembership(),
      config: {
        selected_module_id: null,
        bookmarks: [],
        terrain_chart: { pto: true, dto: false, bookmarks: ['b-woods'] },
      },
    }
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membership,
      false,
      { realSystemHeader: true },
    )
    const readerContextStore = useReaderContextStore()

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()

    const surface = wrapper.findComponent(TerrainChartSurface)
    expect(surface.props('preferences')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods'],
    })
    expect(surface.props('savePreferences')).toBeTypeOf('function')
    expect(wrapper.find('[data-test="terrain-chart-pto-toggle"]').attributes('aria-pressed')).toBe(
      'true',
    )

    await wrapper.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await nextTick()

    expect(surface.props('preferences')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(readerContextStore.sessionTerrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(readerContextStore.terrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(contentSource.calls.apiWrite.filter((call) => call.method === 'patch')).toHaveLength(0)
  })

  it('saves TEC preferences through membership update and updates the device copy on success', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const membership: Membership = {
      ...makeMembership(),
      config: {
        selected_module_id: null,
        bookmarks: [],
        terrain_chart: { pto: false, dto: false, bookmarks: [] },
      },
    }
    const savedPreferences = { pto: false, dto: true, bookmarks: ['f-sand'] }
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: {
        data: {
          ...membership,
          config: { ...membership.config, terrain_chart: savedPreferences },
        },
      },
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membership,
      false,
      { realSystemHeader: true },
    )
    const readerContextStore = useReaderContextStore()
    mockToastSuccess.mockReset()
    mockToastError.mockReset()

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="terrain-chart-row"][data-terrain-row-id="f-sand"] [data-test="terrain-chart-bookmark"]')
      .trigger('click')
    await nextTick()
    await wrapper.find('[data-test="terrain-chart-save"]').trigger('click')
    await flushPromises()

    const patches = contentSource.calls.apiWrite.filter((call) => call.method === 'patch')
    expect(patches).toHaveLength(1)
    expect(patches[0]!.url).toBe('/me/memberships/sys1')
    expect(patches[0]!.body).toEqual({
      config: { terrain_chart: savedPreferences },
    })
    expect(readerContextStore.terrainChart('sys1')).toEqual(savedPreferences)
    expect(useMembershipStore().membership?.config?.terrain_chart).toEqual(savedPreferences)
    expect(mockToastSuccess).toHaveBeenCalledTimes(1)
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('does not update the device copy when saving TEC preferences fails', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const membership: Membership = {
      ...makeMembership(),
      config: {
        selected_module_id: null,
        bookmarks: [],
        terrain_chart: { pto: true, dto: false, bookmarks: ['b-woods'] },
      },
    }
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: false,
      errors: { config: ['save failed'] },
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membership,
      false,
      { realSystemHeader: true },
    )
    const readerContextStore = useReaderContextStore()
    mockToastError.mockReset()
    mockToastSuccess.mockReset()
    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="terrain-chart-save"]').trigger('click')
    await flushPromises()

    const patches = contentSource.calls.apiWrite.filter((call) => call.method === 'patch')
    expect(patches).toHaveLength(1)
    expect(patches[0]!.body).toEqual({
      config: {
        terrain_chart: { pto: true, dto: false, bookmarks: ['b-woods'] },
      },
    })
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(mockToastError).toHaveBeenCalledTimes(1)
    expect(readerContextStore.terrainChart('sys1')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods'],
    })
  })

  it('uses the device copy and disables Save for a signed-out reader', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const pinia = createPinia()
    setActivePinia(pinia)
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      bookmarks: [],
      terrainChart: { pto: true, dto: false, bookmarks: ['b-woods'] },
    })
    const wrapper = await mountSystemView(
      pinia,
      '/systems/sys1',
      null,
      false,
      { realSystemHeader: true },
    )
    const readerContextStore = useReaderContextStore()
    useAuthStore().user = null
    await nextTick()

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    const surface = wrapper.findComponent(TerrainChartSurface)
    expect(surface.props('preferences')).toEqual({
      pto: true,
      dto: false,
      bookmarks: ['b-woods'],
    })
    expect(surface.props('savePreferences')).toBeNull()
    const save = wrapper.find('[data-test="terrain-chart-save"]')
    expect(save.attributes('disabled')).toBeDefined()
    expect(save.attributes('title')).toBe('Available when signed in and online')

    await wrapper.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await nextTick()

    expect(readerContextStore.terrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(contentSource.calls.apiWrite.filter((call) => call.method === 'patch')).toHaveLength(0)
  })

  it('disables Save while offline but keeps the device working copy usable', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const membership: Membership = {
      ...makeMembership(),
      config: {
        selected_module_id: null,
        bookmarks: [],
        terrain_chart: { pto: true, dto: false, bookmarks: ['b-woods'] },
      },
    }
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membership,
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()

    const online = useOnline()
    online.online.value = false
    await nextTick()

    const surface = wrapper.findComponent(TerrainChartSurface)
    expect(surface.props('savePreferences')).toBeNull()
    const save = wrapper.find('[data-test="terrain-chart-save"]')
    expect(save.attributes('disabled')).toBeDefined()
    expect(save.attributes('title')).toBe('Available when signed in and online')

    await wrapper.find('[data-test="terrain-chart-dto-toggle"]').trigger('click')
    await nextTick()

    expect(useReaderContextStore().terrainChart('sys1')).toEqual({
      pto: true,
      dto: true,
      bookmarks: ['b-woods'],
    })
    expect(contentSource.calls.apiWrite.filter((call) => call.method === 'patch')).toHaveLength(0)
    online.online.value = true
  })

  it('uses the device copy and disables Save without a membership', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    const pinia = createPinia()
    setActivePinia(pinia)
    useReaderContextStore().remember('sys1', {
      selectedModuleId: null,
      bookmarks: [],
      terrainChart: { pto: false, dto: true, bookmarks: ['f-sand'] },
    })
    const wrapper = await mountSystemView(
      pinia,
      '/systems/sys1',
      null,
      false,
      { realSystemHeader: true },
    )

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    const surface = wrapper.findComponent(TerrainChartSurface)

    expect(surface.props('preferences')).toEqual({
      pto: false,
      dto: true,
      bookmarks: ['f-sand'],
    })
    expect(surface.props('savePreferences')).toBeNull()
    const save = wrapper.find('[data-test="terrain-chart-save"]')
    expect(save.attributes('disabled')).toBeDefined()
    expect(save.attributes('title')).toBe('Available when signed in and online')
  })

  it('renders the detail Rule# link with the active module context, popup, and navigation', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad({ slug: 'asl' })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [
        makeRule('core-1', 'core', '1.1'),
        makeRule('core-b13', 'core', 'B.13'),
      ],
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      true,
      { realSystemHeader: true },
    )

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper
      .find('[data-test="terrain-chart-row"][data-terrain-row-id="b-woods"] [data-test="terrain-chart-row-select"]')
      .trigger('click')
    await nextTick()

    const ruleContent = wrapper.find('[data-test="terrain-chart-detail-rule"]')
    expect(ruleContent.attributes('data-rule-context')).toBe('core')
    const link = ruleContent.find('a[data-rule-number="B.13"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('data-rule-state')).toBe('active')

    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    try {
      link.element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      vi.advanceTimersByTime(150)
      await nextTick()
      const popup = useInteractionStore().popupState.content
      expect(popup?.type).toBe('rule')
      if (popup?.type !== 'rule') throw new Error('expected rule popup')
      expect(popup.rule.id).toBe('core-b13')
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }

    await link.trigger('click')
    await flushPromises()
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>
    expect(router.currentRoute.value.name).toBe('system-rule')
    expect(router.currentRoute.value.params['ruleId']).toBe('core-b13')
  })

  it('opens a Super Search terrain target with detail shown on a narrow layout without saving preferences', async () => {
    installViewportMatchMedia(1200)
    mockSystemLoad({ slug: 'asl' })
    const membership: Membership = {
      ...makeMembership(),
      config: {
        selected_module_id: null,
        terrain_chart: { pto: false, dto: false, bookmarks: [] },
      },
    }
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membership,
      false,
      { realSystemHeader: true },
    )
    const store = useTerrainChartStore()
    const readerContextStore = useReaderContextStore()

    await wrapper.find('[data-test="terrain-chart-toolbar-button"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-test="terrain-chart-search"]').setValue('old search')
    store.setTargetRow('f-sand')
    await nextTick()
    await flushPromises()

    expect(store.selectedRowId).toBe('f-sand')
    expect(store.revealChartOverrides).toEqual(['F'])
    expect(
      (wrapper.find('[data-test="terrain-chart-search"]').element as HTMLInputElement).value,
    ).toBe('')
    expect(wrapper.find('[data-test="terrain-chart-dto-toggle"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(wrapper.find('[data-test="terrain-chart-detail-label"]').text()).toBe('Sand')
    expect(wrapper.find('[data-test="terrain-chart-list-pane"]').classes()).toContain('hidden')
    expect(wrapper.find('[data-test="terrain-chart-detail-pane"]').classes()).toContain('flex')
    expect(useMembershipStore().membership?.config?.terrain_chart).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(readerContextStore.terrainChart('sys1')).toEqual({
      pto: false,
      dto: false,
      bookmarks: [],
    })
    expect(contentSource.calls.apiWrite.filter((call) => call.method === 'patch')).toHaveLength(0)
  })
})

describe('SystemView — Tank Tool', () => {
  beforeEach(() => {
    resetSystemMocks()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  function seedVehicleGameData(): void {
    contentSource.seedDraftContent({
      moduleId: 'core',
      gameData: [
        makeGameDatum('vehicle-panther', {
          module_id: 'core',
          type: 'vehicle',
          slug: 'panther',
          name: 'PzKpfw V Panther',
          content: makeVehicleContent({
            id: 'vehicle-panther',
            name: 'PzKpfw V Panther',
          }) as unknown as Record<string, unknown>,
        }),
      ],
    })
  }

  it('shows the Tank Tool toolbar button and opens and closes the surface', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedVehicleGameData()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    const panelStore = useGameDataPanelStore()
    const button = () => wrapper.find('[data-test="tank-tool-toolbar-button"]')

    expect(button().exists()).toBe(true)
    await button().trigger('click')
    await nextTick()

    const panel = wrapper.find('[data-test="tank-panel"]')
    expect(panel.exists()).toBe(true)
    expect(panel.find('[data-test="tank-panel-title"]').text()).toBe('Tank Tool')
    expect(panel.find('[data-test="tank-calculator-toggle"]').exists()).toBe(true)
    expect(panelStore.tankToolOpen).toBe(true)
    expect(button().attributes('aria-pressed')).toBe('true')

    await panel.find('[data-test="tank-panel-close"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)
    expect(panelStore.tankToolOpen).toBe(false)
  })

  it('does not show the Tank Tool button or mount the surface without vehicles or ordnance', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )

    expect(wrapper.find('[data-test="tank-tool-toolbar-button"]').exists()).toBe(false)
    useGameDataPanelStore().openTankTool()
    await nextTick()
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)
  })

  it('closes the Tank Tool and resets its session state on System switch', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedVehicleGameData()
    contentSource.seedServerSystem({
      id: 'sys2',
      slug: 'other',
      config: { global_rule_numbers: false },
      modules: [{ id: 'core', permissions: draftPermissions, isCore: true, sortOrder: 0 }],
    })
    contentSource.seedDraftContent({
      systemId: 'sys2',
      moduleId: 'core',
      rules: [makeRule('core-2', 'core', '2.1')],
    })
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="tank-tool-toolbar-button"]').trigger('click')
    await nextTick()
    const store = useTankToolStore()
    store.setActiveView('calculator')
    store.reference.searchQuery = 'panther'
    store.calculator.attackerId = 'vehicle-panther'
    store.calculator.ammo = 'HEAT'
    await nextTick()
    expect(store.activeView).toBe('calculator')

    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>
    await router.push('/systems/sys2')
    await flushPromises()
    await nextTick()

    expect(useSystemStore().currentSystem?.slug).toBe('other')
    expect(useGameDataPanelStore().tankToolOpen).toBe(false)
    expect(store.activeView).toBe('reference')
    expect(store.reference.searchQuery).toBe('')
    expect(store.calculator.attackerId).toBeNull()
    expect(store.calculator.ammo).toBe('AP')
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tank-tool-toolbar-button"]').exists()).toBe(false)
  })

  it('closes the Tank Tool and resets its session state on unmount', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedVehicleGameData()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="tank-tool-toolbar-button"]').trigger('click')
    await nextTick()
    const store = useTankToolStore()
    store.setActiveView('calculator')
    store.reference.searchQuery = 'panther'
    store.calculator.ammo = 'HEAT'
    await nextTick()
    expect(store.activeView).toBe('calculator')

    wrapper.unmount()
    mountedWrappers.splice(0)

    expect(useGameDataPanelStore().tankToolOpen).toBe(false)
    expect(store.activeView).toBe('reference')
    expect(store.reference.searchQuery).toBe('')
    expect(store.calculator.ammo).toBe('AP')
  })

  it('closes the Tank Tool and resets its session state when vehicles and ordnance disappear', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedVehicleGameData()
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      makeMembership(),
      false,
      { realSystemHeader: true },
    )
    await wrapper.find('[data-test="tank-tool-toolbar-button"]').trigger('click')
    await nextTick()
    const contentStore = useContentStore()
    const store = useTankToolStore()
    store.setActiveView('calculator')
    store.reference.searchQuery = 'panther'
    await nextTick()

    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'game-data',
      moduleId: 'core',
      items: [],
    })
    contentSource.seedSavedCopy({
      source: 'draft',
      kind: 'game-data',
      moduleId: 'exp',
      items: [],
    })
    await contentStore.fetchGameData('sys1', 'core')
    await contentStore.fetchGameData('sys1', 'exp')
    await nextTick()

    expect(contentStore.activeVehicles).toHaveLength(0)
    expect(contentStore.activeOrdnance).toHaveLength(0)
    expect(useGameDataPanelStore().tankToolOpen).toBe(false)
    expect(store.activeView).toBe('reference')
    expect(store.reference.searchQuery).toBe('')
    expect(wrapper.find('[data-test="tank-panel"]').exists()).toBe(false)
  })
})

describe('SystemView — resizable and pinnable reader panels', () => {
  beforeEach(() => {
    resetSystemMocks()
    localStorage.clear()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  function leftPanel(wrapper: Awaited<ReturnType<typeof mountSystemView>>) {
    return wrapper.find('[data-test="left-panel"]')
  }

  it('starts an unpinned left panel closed and docks it when opened on a large screen', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)
    const panelStore = useLeftPanelStore(pinia)

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.open).toBe(false)
    expect(leftPanel(wrapper).classes()).toContain('hidden')

    panelStore.open = true
    await nextTick()

    expect(leftPanel(wrapper).exists()).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('docks a small-screen pinned left panel with working tabs and keeps it open as an overlay when unpinned', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)
    const panelStore = useLeftPanelStore(pinia)

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')

    panelStore.activeTab = 'index'
    const treeTab = leftPanel(wrapper).find('button[aria-label="Tree"]')
    expect(treeTab).toBeDefined()
    await treeTab!.trigger('mousedown')
    expect(panelStore.activeTab).toBe('tree')
    expect(wrapper.find('[data-test="left-panel-resize"]').classes()).toContain('touch-none')
    expect(leftPanel(wrapper).find('button[title="Unpin panel"]').exists()).toBe(false)

    appSettings.sidebarPinned = false
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(panelStore.surface).toBe('overlay')
    expect(leftPanel(wrapper).exists()).toBe(false)
  })

  it('moves an open left panel from overlay to docked when the viewport grows', async () => {
    const viewport = installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('index')
    expect(panelStore.open).toBe(true)
    expect(panelStore.surface).toBe('overlay')
    expect(leftPanel(wrapper).exists()).toBe(false)

    viewport.setWidth(900)
    await nextTick()

    expect(panelStore.open).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('keeps a pinned left panel docked when the viewport shrinks to small widths', async () => {
    const viewport = installViewportMatchMedia(900)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const appSettings = useAppSettingsStore(pinia)
    const panelStore = useLeftPanelStore(pinia)

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')

    viewport.setWidth(600)
    await nextTick()

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(leftPanel(wrapper).classes()).not.toContain('hidden')
  })

  it('applies the remembered left-panel pin preference on the next mount', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })

    expect(useAppSettingsStore(pinia).sidebarPinned).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')
    expect(useLeftPanelStore(pinia).open).toBe(true)
  })

  it('opens the remembered pinned right panel on the next mount', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    const right = wrapper.find('[data-test="sop-panel"]')
    expect(useAppSettingsStore(pinia).sopPanelPinned).toBe(true)
    expect(right.exists()).toBe(true)
    expect(right.find('[data-test="sop-panel-title"]').text()).toBe('Portable Sequence of Play')
  })

  it('focuses the Index search input when the Index tab opens and refocuses on reopen', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), true, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('index')
    await flushPromises()
    await nextTick()

    const search = leftPanel(wrapper).find('[data-test="index-search"]').element
    expect(document.activeElement).toBe(search)

    panelStore.open = false
    await flushPromises()
    panelStore.open = true
    await flushPromises()
    await nextTick()

    expect(document.activeElement).toBe(search)
  })

  it('focuses the first available bookmark or history entry and navigates with arrow keys', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const membership = sharedMembership('sys1', {
      selected_module_id: null,
      bookmarks: [
        { type: 'rule', id: 'missing', mode: 'draft', label: '0 Missing', sublabel: '0' },
        { type: 'rule', id: 'core-1', mode: 'draft' },
        { type: 'rule', id: 'exp-1', mode: 'draft' },
      ],
    })
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', membership, true, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)
    const historyStore = useHistoryStore(pinia)

    historyStore.record({
      type: 'rule',
      id: 'core-1',
      systemId: 'sys1',
      mode: 'draft',
      title: 'Rule 1.1',
      number: '1.1',
    })
    historyStore.record({
      type: 'rule',
      id: 'exp-1',
      systemId: 'sys1',
      mode: 'draft',
      title: 'Rule E.1',
      number: 'E.1',
    })

    panelStore.openToTab('bookmarks')
    await flushPromises()
    await nextTick()

    const bookmarkEntries = Array.from(
      leftPanel(wrapper).element.querySelectorAll<HTMLButtonElement>('button[data-panel-entry]'),
    )
    expect(bookmarkEntries).toHaveLength(3)
    expect(bookmarkEntries[0]!.disabled).toBe(true)
    expect(document.activeElement).toBe(bookmarkEntries[1])
    expect(bookmarkEntries[1]!.textContent).toContain('Draft')
    expect(bookmarkEntries[2]!.textContent).toContain('Draft')

    bookmarkEntries[1]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
    expect(document.activeElement).toBe(bookmarkEntries[2])
    bookmarkEntries[2]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
    expect(document.activeElement).toBe(bookmarkEntries[1])

    panelStore.openToTab('history')
    await flushPromises()
    await nextTick()

    const historyEntries = Array.from(
      leftPanel(wrapper).element.querySelectorAll<HTMLButtonElement>('button[data-panel-entry]'),
    )
    expect(historyEntries).toHaveLength(2)
    expect(document.activeElement).toBe(historyEntries[0])
    expect(historyEntries[0]!.textContent).toContain('Draft')
    expect(historyEntries[1]!.textContent).toContain('Draft')

    historyEntries[0]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
    expect(document.activeElement).toBe(historyEntries[1])
    historyEntries[1]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    )
    expect(document.activeElement).toBe(historyEntries[0])
  })

  it('wraps Tree arrow navigation over the visible tree nodes', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(
      pinia,
      '/systems/sys1',
      sharedMembership('sys1', { selected_module_id: 'exp' }),
      true,
      { realLeftPanel: true },
    )
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('tree')
    await nextTick()

    const nodes = Array.from(
      leftPanel(wrapper).element.querySelectorAll<HTMLButtonElement>('button[data-tree-node]'),
    )
    expect(nodes.length).toBeGreaterThan(1)

    nodes[0]!.focus()
    nodes[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(document.activeElement).toBe(nodes[nodes.length - 1])

    nodes[nodes.length - 1]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
    expect(document.activeElement).toBe(nodes[0])
  })

  it('opens the left panel from shortcuts without changing its docked or overlay surface', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('history')
    await nextTick()
    expect(panelStore.activeTab).toBe('history')
    expect(panelStore.open).toBe(true)
    expect(leftPanel(wrapper).classes()).toContain('flex')

    viewport.setWidth(600)
    await nextTick()

    panelStore.openToTab('bookmarks')
    expect(panelStore.activeTab).toBe('bookmarks')
    expect(panelStore.open).toBe(true)
    expect(panelStore.surface).toBe('overlay')
    expect(leftPanel(wrapper).exists()).toBe(false)
  })

  it('toggles module expansion from the tree headers through the left-panel store', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
    })
    const panelStore = useLeftPanelStore(pinia)
    panelStore.openToTab('tree')
    await nextTick()

    const panel = leftPanel(wrapper)
    const moduleHeader = panel
      .findAll('button')
      .find((button) => button.text().includes('Module core'))
    expect(moduleHeader).toBeDefined()
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)

    await moduleHeader!.trigger('click')
    expect(panelStore.expandedModuleIds.has('core')).toBe(false)

    await moduleHeader!.trigger('click')
    expect(panelStore.expandedModuleIds.has('core')).toBe(true)
  })

  it('restores independently remembered left and right panel widths', async () => {
    installViewportMatchMedia(1600)
    localStorage.setItem('panel-left-width', '350')
    localStorage.setItem('panel-right-width', '500')
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
      realSopSurface: true,
    })
    const panelStore = useLeftPanelStore(pinia)
    panelStore.open = true
    await nextTick()

    expect(styleWidth(leftPanel(wrapper))).toBe('350px')

    await wrapper.find('[data-test="sop-toolbar-button"]').trigger('click')
    await nextTick()

    const rightPanel = wrapper.find('[data-test="sop-panel"]')
    expect(rightPanel.exists()).toBe(true)
    expect(styleWidth(rightPanel)).toBe('500px')
    expect(styleWidth(leftPanel(wrapper))).toBe('350px')
  })
})

describe('SystemView — left overlay through the real header and Sheet', () => {
  beforeEach(() => {
    resetSystemMocks()
    localStorage.clear()
  })

  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
    localStorage.clear()
    document.body.replaceChildren()
  })

  function openOverlay(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>('[data-test="left-panel-overlay"]')
  }

  function isOverlayOpen(wrapper: Awaited<ReturnType<typeof mountSystemView>>): boolean {
    return (
      wrapper.find('[data-test="left-panel-trigger"]').attributes('aria-pressed') === 'true' &&
      wrapper.find('[data-test="left-panel"]').exists() === false &&
      openOverlay() !== null
    )
  }

  async function openFromHeader(
    wrapper: Awaited<ReturnType<typeof mountSystemView>>,
  ): Promise<HTMLElement> {
    await wrapper.find('[data-test="left-panel-trigger"]').trigger('click')
    await flushPromises()
    expect(isOverlayOpen(wrapper)).toBe(true)
    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    return overlay!
  }

  async function mountRealShell(
    pinia = createPinia(),
    path = '/systems/sys1',
    options: {
      realSopSurface?: boolean
      withGlobalShortcuts?: boolean
    } = {},
  ) {
    return mountSystemView(pinia, path, makeMembership(), true, {
      realLeftPanel: true,
      realSystemHeader: true,
      ...options,
    })
  }

  it('mounts one left-panel content module for both docked and overlay surfaces', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    await wrapper.find('[data-test="left-panel-trigger"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('flex')
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-resize"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-overlay"]')).toHaveLength(0)

    viewport.setWidth(600)
    await flushPromises()

    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)
    expect(document.querySelectorAll('[data-test="left-panel-overlay"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-overlay-resize"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-resize"]')).toHaveLength(0)

    await wrapper.find('[data-test="left-panel-trigger"]').trigger('click')
    await flushPromises()
    await nextTick()
    await flushPromises()

    expect(useLeftPanelStore(pinia).open).toBe(false)
    expect(wrapper.find('[data-test="left-panel-trigger"]').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)
    expect(
      document.querySelectorAll('[data-test="left-panel-tablist"]').length,
    ).toBeLessThanOrEqual(1)
  })

  it('keeps local tab state and one content instance across docked and overlay transitions', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)

    panelStore.openToTab('index')
    await flushPromises()
    const dockedInput = wrapper.find(
      '[data-test="left-panel"] [data-test="index-search"]',
    )
    await dockedInput.setValue('terrain')
    expect(document.querySelectorAll('[data-test="index-search"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)

    viewport.setWidth(600)
    await flushPromises()
    await nextTick()

    expect(isOverlayOpen(wrapper)).toBe(true)
    const overlayInput = openOverlay()!.querySelector<HTMLInputElement>(
      '[data-test="index-search"]',
    )
    expect(overlayInput?.value).toBe('terrain')
    expect(document.querySelectorAll('[data-test="index-search"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)

    viewport.setWidth(900)
    await flushPromises()
    await nextTick()

    const restoredInput = wrapper.find(
      '[data-test="left-panel"] [data-test="index-search"]',
    )
    expect((restoredInput.element as HTMLInputElement).value).toBe('terrain')
    expect(document.querySelectorAll('[data-test="index-search"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)
  })

  it('resizes the docked panel once and shares the remembered width with the overlay', async () => {
    const viewport = installViewportMatchMedia(900)
    localStorage.setItem('panel-left-width', '250')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    await trigger.trigger('click')
    await flushPromises()

    const docked = wrapper.find('[data-test="left-panel"]')
    expect(styleWidth(docked)).toBe('250px')
    expect(document.querySelectorAll('[data-test="left-panel-resize"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-overlay-resize"]')).toHaveLength(0)

    const handle = docked.find('[data-test="left-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 230 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 230 }))
    await nextTick()

    expect(localStorage.getItem('panel-left-width')).toBe('280')
    expect(styleWidth(wrapper.find('[data-test="left-panel"]'))).toBe('280px')

    viewport.setWidth(600)
    await flushPromises()

    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(styleWidth(openOverlay()!)).toBe('280px')
    expect(document.querySelectorAll('[data-test="left-panel-overlay-resize"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-test="left-panel-resize"]')).toHaveLength(0)
  })

  it('uses the remembered resizable width in the real overlay and keeps pin and close usable', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('panel-left-width', '220')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const appSettings = useAppSettingsStore(pinia)

    const overlay = await openFromHeader(wrapper)
    expect(styleWidth(overlay)).toBe('220px')
    expect(overlay.querySelector('[data-test="left-panel-close"]')).not.toBeNull()
    expect(overlay.querySelector('[data-slot="dialog-close"]')).toBeNull()

    const pin = overlay.querySelector<HTMLElement>('button[title="Pin panel"]')
    expect(pin).not.toBeNull()

    const handle = overlay.querySelector<HTMLElement>('[data-test="left-panel-overlay-resize"]')
    expect(handle).not.toBeNull()
    expect(handle!.classList.contains('touch-none')).toBe(true)

    handle!.dispatchEvent(new MouseEvent('pointerdown', { clientX: 180 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 210 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 210 }))
    await nextTick()

    expect(localStorage.getItem('panel-left-width')).toBe('250')
    expect(styleWidth(openOverlay()!)).toBe('250px')

    pin!.click()
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(false)
    const docked = wrapper.find('[data-test="left-panel"]')
    expect(docked.classes()).toContain('flex')
    expect(styleWidth(docked)).toBe('210px')
    expect(docked.find('button[title="Unpin panel"]').exists()).toBe(false)

    const trigger = wrapper.find('[data-test="left-panel-trigger"]')
    await trigger.trigger('click')
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.open).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(styleWidth(openOverlay()!)).toBe('250px')
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)
  })

  it('closes the real overlay from its inline close control', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    const overlay = await openFromHeader(wrapper)
    const close = overlay.querySelector<HTMLElement>('[data-test="left-panel-close"]')
    expect(close).not.toBeNull()

    close!.click()
    await flushPromises()

    expect(useLeftPanelStore(pinia).open).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
  })

  it('navigates to a Rule from the overlay and dismisses only the narrow overlay', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1')
    const panelStore = useLeftPanelStore(pinia)
    const router = wrapper.vm.$router as ReturnType<typeof buildRouter>

    const overlay = await openFromHeader(wrapper)
    const node = overlay.querySelector<HTMLElement>(
      'button[data-tree-node][data-rule-id="core-1"]',
    )
    expect(node).not.toBeNull()

    node!.click()
    await flushPromises()
    await nextTick()
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('system-rule')
    expect(router.currentRoute.value.params['ruleId']).toBe('core-1')
    expect(panelStore.open).toBe(false)
    expect(wrapper.find('[data-test="left-panel-trigger"]').attributes('aria-pressed')).toBe(
      'false',
    )
  })

  it('restores the left-panel Tree scroll position after closing and reopening the overlay', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    const overlay = await openFromHeader(wrapper)
    const viewport = overlay.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    expect(viewport).not.toBeNull()
    viewport!.scrollTop = 180
    viewport!.dispatchEvent(new Event('scroll'))

    overlay.querySelector<HTMLElement>('[data-test="left-panel-close"]')!.click()
    await flushPromises()
    expect(useLeftPanelStore(pinia).open).toBe(false)
    viewport!.scrollTop = 0

    const reopened = await openFromHeader(wrapper)
    const restored = reopened.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    expect(restored!.scrollTop).toBe(180)
  })

  it('restores the docked Tree scroll position after closing and reopening the panel', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    await trigger.trigger('click')
    await flushPromises()
    const viewport = wrapper.find(
      '[data-test="left-panel"] [data-slot="scroll-area-viewport"]',
    ).element as HTMLElement
    viewport.scrollTop = 220
    viewport.dispatchEvent(new Event('scroll'))

    await trigger.trigger('click')
    await flushPromises()
    expect(viewport.scrollTop).toBe(220)
    // Browsers may drop the offset while the panel is hidden.
    viewport.scrollTop = 0

    await trigger.trigger('click')
    await flushPromises()
    expect(viewport.scrollTop).toBe(220)
  })

  it('focuses the first eligible tree node when the Tree tab opens', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    await trigger.trigger('click')
    await flushPromises()
    await nextTick()

    const treeNodes = () =>
      Array.from(
        wrapper
          .find('[data-test="left-panel"]')
          .element.querySelectorAll<HTMLButtonElement>('button[data-tree-node]'),
      )
    expect(treeNodes().length).toBeGreaterThan(0)
    expect(document.activeElement).toBe(treeNodes()[0])

    treeNodes()[1]?.focus()
    panelStore.openToTab('index')
    await flushPromises()
    await nextTick()
    panelStore.openToTab('tree')
    await flushPromises()
    await nextTick()

    expect(document.activeElement).toBe(treeNodes()[0])

    treeNodes()[1]?.focus()
    await trigger.trigger('click')
    await flushPromises()
    await trigger.trigger('click')
    await flushPromises()
    await nextTick()

    expect(document.activeElement).toBe(treeNodes()[0])
  })

  it('moves an open docked panel into the overlay when the viewport shrinks below the breakpoint', async () => {
    const viewport = installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    expect(trigger.exists()).toBe(true)
    expect(trigger.attributes('aria-pressed')).toBe('false')
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('hidden')

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(trigger.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('flex')
    expect(isOverlayOpen(wrapper)).toBe(false)

    viewport.setWidth(600)
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(openOverlay()).not.toBeNull()
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)
  })

  it('toggles and highlights the left panel from the top-bar button on wide screens', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')
    const left = wrapper.find('[data-test="left-panel"]')

    expect(trigger.exists()).toBe(true)
    expect(trigger.attributes('aria-pressed')).toBe('false')
    expect(left.classes()).toContain('hidden')

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(trigger.attributes('aria-pressed')).toBe('true')
    expect(trigger.classes()).toEqual(expect.arrayContaining(['bg-muted', 'text-primary']))
    expect(left.classes()).toContain('flex')

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(false)
    expect(trigger.attributes('aria-pressed')).toBe('false')
    expect(trigger.classes()).not.toContain('bg-muted')
    expect(left.classes()).toContain('hidden')
  })

  it('unpins a closed wide-screen panel but still reopens it docked', async () => {
    installViewportMatchMedia(900)
    localStorage.setItem('settings.sidebarPinned', 'true')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const appSettings = useAppSettingsStore(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')
    const left = wrapper.find('[data-test="left-panel"]')

    expect(appSettings.sidebarPinned).toBe(true)
    expect(panelStore.open).toBe(true)
    expect(left.classes()).toContain('flex')

    await trigger.trigger('click')
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.open).toBe(false)
    expect(left.classes()).toContain('hidden')

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(left.classes()).toContain('flex')
    expect(isOverlayOpen(wrapper)).toBe(false)
  })

  it('keeps pinned left and right panels within a narrow viewport', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sidebarPinned', 'true')
    localStorage.setItem('settings.sopPanelPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    localStorage.setItem('panel-right-width', '500')
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realLeftPanel: true,
      realSopSurface: true,
    })

    const left = wrapper.find('[data-test="left-panel"]')
    expect(left.classes()).toContain('flex')
    expect(styleWidth(left)).toBe('112px')
    expect(left.find('[data-test="left-panel-tablist"]').classes()).toContain('flex-wrap')
    const leftControls = left.find('[data-test="left-panel-controls"]')
    expect(leftControls.classes()).toContain('shrink-0')
    expect(leftControls.find('button').exists()).toBe(false)

    const right = wrapper.find('[data-test="sop-panel"]')
    expect(right.exists()).toBe(true)
    expect(styleWidth(right)).toBe('160px')
    expect(wrapper.find('[data-test="reader-area"]').exists()).toBe(true)
    expect(right.find('[data-test="sop-panel-title"]').classes()).toContain('truncate')
    expect(right.find('[data-test="sop-panel-controls"]').classes()).toContain('shrink-0')
    expect(right.find('[data-test="sop-panel-pin"]').exists()).toBe(true)
    expect(right.find('[data-test="sop-panel-close"]').exists()).toBe(true)
  })

  it('keeps the right header controls reachable at the docked minimum width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    const right = wrapper.find('[data-test="sop-panel"]')
    expect((right.element as HTMLElement).style.width).toBe('160px')

    const handle = right.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 260 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 260 }))
    await nextTick()

    expect((right.element as HTMLElement).style.width).toBe('100px')
    expect(right.find('[data-test="sop-panel-title"]').classes()).toContain('truncate')
    expect(right.find('[data-test="sop-panel-header"]').classes()).toContain('px-2')
    const controls = right.find('[data-test="sop-panel-controls"]')
    expect(controls.classes()).toContain('shrink-0')

    for (const control of ['sop-panel-pin', 'sop-panel-close']) {
      const button = right.find(`[data-test="${control}"]`)
      expect(button.exists()).toBe(true)
      expect(button.classes()).toEqual(expect.arrayContaining(['h-6', 'w-6']))
    }
  })

  it('keeps the right header controls reachable at 280px', async () => {
    installViewportMatchMedia(280)
    localStorage.setItem('settings.sopPanelPinned', 'true')
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountSystemView(pinia, '/systems/sys1', makeMembership(), false, {
      realSopSurface: true,
    })

    const right = wrapper.find('[data-test="sop-panel"]')
    expect((right.element as HTMLElement).style.width).toBe('140px')

    const handle = right.find('[data-test="sop-panel-resize"]')
    handle.element.dispatchEvent(new MouseEvent('pointerdown', { clientX: 200 }))
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 240 }))
    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 240 }))
    await nextTick()

    expect((right.element as HTMLElement).style.width).toBe('100px')
    expect(right.find('[data-test="sop-panel-controls"]').classes()).toContain('shrink-0')
    for (const control of ['sop-panel-pin', 'sop-panel-close']) {
      const button = right.find(`[data-test="${control}"]`)
      expect(button.exists()).toBe(true)
      expect(button.classes()).toEqual(expect.arrayContaining(['h-6', 'w-6']))
    }
  })

  it('gives the overlay roomier bounds than the docked panel while sharing the remembered width', async () => {
    installViewportMatchMedia(320)
    localStorage.setItem('settings.sidebarPinned', 'true')
    localStorage.setItem('panel-left-width', '480')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const appSettings = useAppSettingsStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    const docked = wrapper.find('[data-test="left-panel"]')
    expect(styleWidth(docked)).toBe('112px')
    expect(docked.find('button[title="Unpin panel"]').exists()).toBe(false)

    await trigger.trigger('click')
    await flushPromises()

    expect(appSettings.sidebarPinned).toBe(false)
    expect(panelStore.open).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)

    await trigger.trigger('click')
    await flushPromises()

    expect(panelStore.open).toBe(true)
    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    expect(styleWidth(overlay!)).toBe('288px')
    expect(overlay!.querySelector('[data-test="left-panel-close"]')).not.toBeNull()
    expect(localStorage.getItem('panel-left-width')).toBe('480')

    const pin = overlay!.querySelector<HTMLElement>('button[title="Pin panel"]')
    expect(pin).not.toBeNull()
    pin!.click()
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(appSettings.sidebarPinned).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(styleWidth(wrapper.find('[data-test="left-panel"]'))).toBe('112px')
  })

  it('highlights a Rule revealed from the Show in tree button for two seconds', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad({ tocDepth: 0, nestedCoreRule: true })
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1/rule/core-1')
    const panelStore = useLeftPanelStore(pinia)
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

    vi.useFakeTimers()
    try {
      await wrapper.find('button[title="Show in tree"]').trigger('click')
      await nextTick()
      await nextTick()
      await nextTick()

      expect(panelStore.open).toBe(true)
      expect(panelStore.activeTab).toBe('tree')
      const node = wrapper
        .find('[data-test="left-panel"]')
        .find('button[data-tree-node][data-rule-id="core-1"]')
      expect(node.exists()).toBe(true)
      expect(document.activeElement).toBe(node.element)
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'nearest' })
      expect(node.attributes('data-highlighted')).toBe('true')

      vi.advanceTimersByTime(1999)
      await nextTick()
      expect(node.attributes('data-highlighted')).toBe('true')

      vi.advanceTimersByTime(1)
      await nextTick()
      expect(node.attributes('data-highlighted')).toBeUndefined()
    } finally {
      vi.useRealTimers()
      scrollIntoView.mockRestore()
    }
  })

  it('focuses the Tree in the visible overlay from the real keyboard shortcut', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1/rule/core-1', {
      withGlobalShortcuts: true,
    })
    const panelStore = useLeftPanelStore(pinia)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
    await flushPromises()
    await nextTick()

    expect(panelStore.activeTab).toBe('tree')
    expect(panelStore.open).toBe(true)

    const overlay = openOverlay()
    expect(overlay).not.toBeNull()
    const visibleNode = overlay!.querySelector<HTMLElement>(
      'button[data-tree-node][data-rule-id="core-1"]',
    )
    expect(visibleNode).not.toBeNull()
    expect(document.activeElement).toBe(visibleNode)

    // Only the visible overlay is mounted; no hidden docked copy consumes focus.
    expect(wrapper.find('[data-test="left-panel"]').exists()).toBe(false)
    expect(document.querySelectorAll('[data-test="left-panel-tablist"]')).toHaveLength(1)
  })

  it('toggles the other panel shortcuts closed when their tab is already open', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    await mountRealShell(pinia, '/systems/sys1/rule/core-1', { withGlobalShortcuts: true })
    const panelStore = useLeftPanelStore(pinia)

    for (const [key, tab] of [
      ['i', 'index'],
      ['b', 'bookmarks'],
      ['h', 'history'],
    ] as const) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await flushPromises()
      expect(panelStore.activeTab).toBe(tab)
      expect(panelStore.open).toBe(true)

      ;(document.activeElement as HTMLElement | null)?.blur()
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await flushPromises()
      expect(panelStore.activeTab).toBe(tab)
      expect(panelStore.open).toBe(false)
    }

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', bubbles: true }))
    await flushPromises()
    ;(document.activeElement as HTMLElement | null)?.blur()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }))
    await flushPromises()
    expect(panelStore.activeTab).toBe('history')
    expect(panelStore.open).toBe(true)
  })

  it('toggles the Tree shortcut closed without requesting a new tree activation', async () => {
    installViewportMatchMedia(600)
    mockSystemLoad()
    const pinia = createPinia()
    await mountRealShell(pinia, '/systems/sys1/rule/core-1', { withGlobalShortcuts: true })
    const panelStore = useLeftPanelStore(pinia)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
    await flushPromises()
    expect(panelStore.open).toBe(true)
    expect(panelStore.activeTab).toBe('tree')
    expect(panelStore.treeActivatedTick).toBe(1)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
    await flushPromises()
    await nextTick()
    expect(panelStore.open).toBe(false)
    expect(panelStore.treeActivatedTick).toBe(1)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
    await flushPromises()
    expect(panelStore.open).toBe(true)
    expect(panelStore.treeActivatedTick).toBe(2)
  })

  it('toggles the SOP with the s shortcut on wide screens', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    seedSop('core', 'Portable Sequence of Play')
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1', {
      realSopSurface: true,
      withGlobalShortcuts: true,
    })

    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="sop-toolbar-button"]').attributes('aria-pressed')).toBe(
      'true',
    )

    const search = wrapper.find('[data-sop-search]').element as HTMLInputElement
    expect(document.activeElement).toBe(search)
    search.blur()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-test="sop-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="sop-toolbar-button"]').attributes('aria-pressed')).toBe(
      'false',
    )
  })

  it('toggles the full-screen SOP modal with the s shortcut and blocks it in inputs', async () => {
    installViewportMatchMedia(1200)
    mockSystemLoad()
    seedSop('core', 'Narrow Sequence')
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1', {
      realSopSurface: true,
      withGlobalShortcuts: true,
    })

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)

    const search = wrapper.find('[data-sop-search]').element as HTMLInputElement
    expect(document.activeElement).toBe(search)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(true)

    search.blur()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-test="sop-modal"]').exists()).toBe(false)
  })

  it('ignores the s shortcut when no SOP is active', async () => {
    installViewportMatchMedia(1600)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia, '/systems/sys1', {
      realSopSurface: true,
      withGlobalShortcuts: true,
    })
    const gameDataPanel = useGameDataPanelStore(pinia)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await flushPromises()

    expect(wrapper.find('[data-test="sop-toolbar-button"]').exists()).toBe(false)
    expect(gameDataPanel.sopOpen).toBe(false)
  })

  it('resizes the overlay with a touch pointer and cancels cleanly', async () => {
    installViewportMatchMedia(600)
    localStorage.setItem('panel-left-width', '220')
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    const overlay = await openFromHeader(wrapper)
    expect(styleWidth(overlay)).toBe('220px')
    const handle = overlay.querySelector<HTMLElement>('[data-test="left-panel-overlay-resize"]')
    expect(handle).not.toBeNull()

    function touchEvent(type: string, clientX: number): MouseEvent {
      const event = new MouseEvent(type, { clientX, bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: 'touch' })
      return event
    }

    handle!.dispatchEvent(touchEvent('pointerdown', 180))
    document.dispatchEvent(touchEvent('pointermove', 195))
    await nextTick()

    expect(styleWidth(openOverlay()!)).toBe('235px')

    document.dispatchEvent(touchEvent('pointercancel', 195))
    await nextTick()

    expect(document.body.style.cursor).toBe('')
    expect(document.body.style.userSelect).toBe('')
    expect(localStorage.getItem('panel-left-width')).toBe('235')

    document.dispatchEvent(touchEvent('pointermove', 260))
    expect(styleWidth(openOverlay()!)).toBe('235px')
  })

  it('uses one fractional-width predicate for docking, the header trigger, and shortcuts', async () => {
    const viewport = installViewportMatchMedia(767.5)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)
    const panelStore = useLeftPanelStore(pinia)
    const trigger = wrapper.find('[data-test="left-panel-trigger"]')

    expect(trigger.classes()).not.toContain('hidden')

    await trigger.trigger('click')
    await flushPromises()
    expect(panelStore.open).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(true)
    expect(trigger.attributes('aria-pressed')).toBe('true')

    viewport.setWidth(768)
    await flushPromises()

    expect(panelStore.open).toBe(true)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(trigger.classes()).not.toContain('hidden')
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('flex')

    panelStore.openToTab('history')
    expect(panelStore.activeTab).toBe('history')
    expect(panelStore.open).toBe(true)
  })

  it('starts an unpinned left panel closed on mount even on a wide screen', async () => {
    installViewportMatchMedia(900)
    mockSystemLoad()
    const pinia = createPinia()
    const wrapper = await mountRealShell(pinia)

    expect(useLeftPanelStore(pinia).open).toBe(false)
    expect(isOverlayOpen(wrapper)).toBe(false)
    expect(wrapper.find('[data-test="left-panel"]').classes()).toContain('hidden')
  })
})

describe('SystemView root TOC', () => {
  afterEach(() => {
    for (const wrapper of mountedWrappers.splice(0)) wrapper.unmount()
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    resetSystemMocks()
  })

  function rootRule(
    id: string,
    moduleId: string,
    number: string,
    sortOrder: number,
    parentId: string | null = null,
  ): Rule {
    return { ...makeRule(id, moduleId, number), sort_order: sortOrder, parent_id: parentId }
  }

  function mockRootTocLoad(globalRuleNumbers: boolean): void {
    contentSource.seedServerSystem({
      id: 'sys1',
      config: { global_rule_numbers: globalRuleNumbers },
      modules: [
        { id: 'core', permissions: draftPermissions, isCore: true, sortOrder: 0 },
        { id: 'exp', permissions: draftPermissions, isCore: false, sortOrder: 1 },
      ],
    })
    contentSource.seedDraftContent({
      moduleId: 'core',
      rules: [
        rootRule('core-2', 'core', '1.2', 2),
        rootRule('core-1', 'core', '1.1', 1),
        rootRule('core-1a', 'core', '1.1.1', 1, 'core-1'),
      ],
    })
    contentSource.seedDraftContent({
      moduleId: 'exp',
      rules: [rootRule('exp-1', 'exp', 'E.1', 1)],
    })
  }

  function membershipWithSelectedModule(moduleId: string): Membership {
    return { ...makeMembership(), config: { selected_module_id: moduleId } }
  }

  it('renders the grouped TOC with one heading per active Module and no badges', async () => {
    mockRootTocLoad(false)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
    )
    const reader = wrapper.find('[data-test="reader-area"]')

    expect(reader.findAll('h2').map((heading) => heading.text())).toEqual([
      'Module core',
      'Module exp',
    ])
    const rows = reader.findAll('button')
    expect(rows.map((row) => row.find('span').text())).toEqual(['1.1', '1.2', 'E.1'])
    expect(reader.findAll('version-status-badge-stub')).toHaveLength(0)
  })

  it('renders the flat TOC across active Modules with a badge on every row', async () => {
    mockRootTocLoad(true)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
    )
    const reader = wrapper.find('[data-test="reader-area"]')

    expect(reader.findAll('h2')).toHaveLength(0)
    const rows = reader.findAll('button')
    expect(rows.map((row) => row.find('span').text())).toEqual(['1.1', '1.2', 'E.1'])
    expect(reader.findAll('version-status-badge-stub')).toHaveLength(3)
  })

  it('renders the grouped tree from each Module root list in the real shell', async () => {
    installViewportMatchMedia(900)
    mockRootTocLoad(false)
    const wrapper = await mountSystemView(
      createPinia(),
      '/systems/sys1',
      membershipWithSelectedModule('exp'),
      false,
      { realLeftPanel: true, realSystemHeader: true },
    )

    const nodes = wrapper
      .find('[data-test="left-panel"]')
      .findAll('button[data-tree-node]')
    expect(nodes.map((node) => node.attributes('data-rule-id'))).toEqual([
      'core-1',
      'core-2',
      'exp-1',
    ])
  })
})
