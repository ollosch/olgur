import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setActivePinia, createPinia } from 'pinia'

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

vi.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: defineComponent({ name: 'ScrollAreaStub', template: '<div><slot /></div>' }),
}))

import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import { useContentStore } from '@/stores/content'
import { useHistoryStore } from '@/stores/history'
import { useMembershipStore } from '@/stores/membership'
import { useReaderContextStore } from '@/stores/readerContext'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useOnline } from '@/composables/useOnline'
import {
  contentSource,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { BookmarkEntry, ModulePermissions } from '@/types/domain'

type ContentStore = ReturnType<typeof useContentStore>

const bothSources: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': true,
}

function selectSource(store: ContentStore, mode: 'draft' | 'release'): void {
  useReaderContextStore().setSourceMode('sys1', mode)
  store.initializeSourceMode()
}

async function seedSystem(permissions: Partial<ModulePermissions>): Promise<void> {
  await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions }] })
}

async function seedManifest(): Promise<void> {
  contentSource.seedManifest({ moduleId: 'mod1' })
  await useContentStore().fetchManifest('sys1')
}

function seedDraftRule(title = 'Draft Rule'): void {
  contentSource.seedSavedCopy({
    source: 'draft',
    kind: 'rules',
    items: [makeRule('draft-1', { number: '1.1', title })],
  })
}

function seedReleasedRule(id = 'snap-1', title = 'Released Rule'): void {
  contentSource.seedSavedCopy({
    source: 'release',
    kind: 'rules',
    versionId: 'v1',
    items: [makeRule(id, { number: '1.1', title })],
  })
}

describe('contentStore.switchViewMode — one source-switch transaction', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('keeps the outgoing source and open Rule until a slow target is ready, then commits atomically', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')

    seedReleasedRule()
    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })

    const pending = store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))

    // Nothing is presented as selected until the target maps are ready.
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    expect(store.viewSwitching).toBe(true)

    deferred.resolve(0)
    const outcome = await pending

    expect(outcome).toMatchObject({
      ok: true,
      reason: 'switched',
      mode: 'release',
      ruleId: 'snap-1',
    })
    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesById.has('draft-1')).toBe(false)
    expect(store.rulesById.get('snap-1')?.title).toBe('Released Rule')
    expect(store.viewSwitching).toBe(false)
  })

  it('reports an unavailable target and leaves the current reader untouched', async () => {
    await seedSystem({ 'content.view_draft': true })
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')

    const outcome = await store.switchViewMode('release')

    expect(outcome).toMatchObject({ ok: false, reason: 'unavailable', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.has('draft-1')).toBe(true)
    expect(store.hasContentLoadFailures).toBe(false)
  })

  it('reports a completely failed target and keeps the current content intact', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')

    contentSource.failReleased('mod1')

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: false, reason: 'failed', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    // A refused switch must not pollute the active reader's failure banner.
    expect(store.hasContentLoadFailures).toBe(false)
    expect(store.viewSwitching).toBe(false)
  })

  it('commits an empty but successfully loaded target', async () => {
    await seedSystem({ 'content.view_released': true })
    const store = useContentStore()

    const outcome = await store.switchViewMode('release')

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', mode: 'release', failures: [] })
    expect(store.effectiveViewMode).toBe('release')
    expect(store.releaseViewEmpty).toBe(true)
  })

  it('commits a partially loaded target with its per-kind failures', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')

    seedReleasedRule()
    contentSource.seedSavedCopy({
      source: 'release',
      kind: 'game-data',
      versionId: 'v1',
      items: [],
    })
    contentSource.failReleased('mod1', 'index')

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', mode: 'release' })
    expect(outcome.failures).toEqual([{ moduleId: 'mod1', kind: 'index' }])
    expect(store.effectiveViewMode).toBe('release')
    expect(store.rulesById.get('snap-1')?.title).toBe('Released Rule')
    expect(store.hasContentLoadFailures).toBe(true)
  })

  it('refuses a concurrent switch without committing it', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')
    seedReleasedRule()

    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })
    const pending = store.switchViewMode('release')
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))

    const second = await store.switchViewMode('draft', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(second).toMatchObject({ ok: false, reason: 'busy', mode: 'draft' })
    expect(store.effectiveViewMode).toBe('draft')

    deferred.resolve(0)
    const first = await pending
    expect(first).toMatchObject({ ok: true, reason: 'switched', mode: 'release' })
  })

  it('discards a preparation whose reader session was superseded', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')
    seedReleasedRule()

    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })
    const pending = store.switchViewMode('release')
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))

    useReaderSessionStore().open('sys1')
    deferred.resolve(0)
    const outcome = await pending

    expect(outcome).toMatchObject({ ok: false, reason: 'stale', mode: 'draft' })
    expect(store.rulesById.get('draft-1')?.title).toBe('Draft Rule')
    expect(store.rulesById.has('snap-1')).toBe(false)
  })

  it('translates an older snapshot Rule by number when its id differs', async () => {
    await seedSystem(bothSources)
    await seedManifest()
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')
    seedReleasedRule()

    const outcome = await store.switchViewMode('release', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({ ok: true, reason: 'switched', ruleId: 'snap-1' })
  })

  it('reports unchanged for the already selected source and still translates the open Rule', async () => {
    await seedSystem(bothSources)
    const store = useContentStore()
    selectSource(store, 'draft')
    seedDraftRule()
    await store.fetchRules('sys1', 'mod1')

    const outcome = await store.switchViewMode('draft', {
      openRule: { id: 'draft-1', number: '1.1', moduleId: 'mod1' },
    })

    expect(outcome).toMatchObject({
      ok: true,
      reason: 'unchanged',
      mode: 'draft',
      ruleId: 'draft-1',
    })
  })
})

// ─── Bookmark and history entry points ───────────────────────────────────────

function makeBookmarkMembership(bookmarks: BookmarkEntry[]) {
  return makeMembership('sys1', { bookmarks })
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/systems/:systemId', name: 'system', component: { template: '<div />' } },
      {
        path: '/systems/:systemId/rule/:ruleId',
        name: 'system-rule',
        component: { template: '<div />' },
      },
    ],
  })
}

async function mountAt(path: string, component: unknown) {
  const router = buildRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(component as never, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

function seedReleaseSource(): void {
  seedReleasedRule()
}

async function seedOpenDraftRule(): Promise<ContentStore> {
  await seedSystem(bothSources)
  await seedManifest()
  const store = useContentStore()
  selectSource(store, 'draft')
  seedDraftRule()
  await store.fetchRules('sys1', 'mod1')
  return store
}

describe('source switch — bookmark and history entry points', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('opens a bookmark through the committed switch with its translated Rule id', async () => {
    const store = await seedOpenDraftRule()
    seedReleaseSource()
    useMembershipStore().setMembership(
      'sys1',
      makeBookmarkMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('release')
    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })

  it('does not navigate a bookmark until the switch has committed', async () => {
    const store = await seedOpenDraftRule()
    seedReleaseSource()
    const deferred = contentSource.deferSavedReads({ source: 'release', kind: 'rules' })
    useMembershipStore().setMembership(
      'sys1',
      makeBookmarkMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await vi.waitFor(() => expect(deferred.pending).toHaveLength(1))

    expect(router.currentRoute.value.params['ruleId']).toBe('draft-1')
    expect(store.effectiveViewMode).toBe('draft')

    deferred.resolve(0)
    await flushPromises()

    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })

  it('leaves the reader in place when a bookmark switch is refused', async () => {
    const store = await seedOpenDraftRule()
    contentSource.failReleased('mod1')
    useMembershipStore().setMembership(
      'sys1',
      makeBookmarkMembership([
        { type: 'rule', id: 'draft-1', mode: 'release', label: '1.1 Draft Rule', sublabel: '1.1' },
      ]),
    )

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', BookmarksTab)
    await wrapper.findAll('.group')[0]!.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('draft')
    expect(store.rulesById.has('draft-1')).toBe(true)
    expect(router.currentRoute.value.params['ruleId']).toBe('draft-1')
  })

  it('opens a history entry through the committed switch with its translated Rule id', async () => {
    const store = await seedOpenDraftRule()
    seedReleaseSource()
    useHistoryStore().record({
      type: 'rule',
      id: 'draft-1',
      systemId: 'sys1',
      mode: 'release',
      title: 'Draft Rule',
      number: '1.1',
    })

    const { router, wrapper } = await mountAt('/systems/sys1/rule/draft-1', HistoryTab)
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(store.effectiveViewMode).toBe('release')
    expect(router.currentRoute.value.params['ruleId']).toBe('snap-1')
  })
})
