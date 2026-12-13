import { describe, it, expect, vi, beforeEach } from 'vitest'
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

import { useBookmarkStore } from '@/stores/bookmarks'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
import {
  contentSource,
  makeMembership,
  makeRule,
} from './helpers/fakeContentSource'
import type { BookmarkEntry, MembershipConfig, ModulePermissions } from '@/types/domain'

const releasedReader: Partial<ModulePermissions> = {
  'content.view_draft': false,
  'content.view_released': true,
}

const draftReader: Partial<ModulePermissions> = {
  'content.view_draft': true,
  'content.view_released': false,
}

function membershipWithBookmarks(
  bookmarks: BookmarkEntry[],
  config: Omit<MembershipConfig, 'bookmarks'> = {},
): ReturnType<typeof makeMembership> {
  return makeMembership('sys1', { ...config, bookmarks })
}

describe('useBookmarkStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  async function setup(bookmarks: BookmarkEntry[] = []) {
    await contentSource.seedSystem({ modules: [{ id: 'mod1', permissions: releasedReader }] })
    const membershipStore = useMembershipStore()
    membershipStore.setMembership('sys1', membershipWithBookmarks(bookmarks))
    const bookmarkStore = useBookmarkStore()
    return { membershipStore, bookmarkStore }
  }

  async function seedReleasedCopy(
    moduleId: string,
    rules: ReturnType<typeof makeRule>[],
  ): Promise<void> {
    contentSource.seedManifest({ moduleId, versionId: 'v1' })
    await useContentStore().fetchManifest('sys1')
    contentSource.seedSavedCopy({ source: 'release', kind: 'rules', moduleId, items: rules })
    contentSource.seedSavedCopy({ source: 'release', kind: 'index', moduleId, items: [] })
    await useContentStore().fetchRules('sys1', moduleId)
  }

  async function seedResolvedContent(draft = false): Promise<void> {
    await contentSource.seedSystem({
      modules: [{ id: 'mod1', permissions: draft ? draftReader : releasedReader }],
    })
    if (draft) {
      contentSource.seedDraftContent({
        moduleId: 'mod1',
        rules: [makeRule('id-1', { number: '1.1' }), makeRule('r1', { number: '1.1' })],
      })
      await useContentStore().fetchRules('sys1', 'mod1')
      return
    }
    await seedReleasedCopy('mod1', [
      makeRule('id-1', { number: '1.1' }),
      makeRule('r1', { number: '1.1' }),
    ])
  }
  it('round-trips a rule bookmark through the membership config', async () => {
    const { membershipStore, bookmarkStore } = await setup()
    await seedResolvedContent()
    const entry: BookmarkEntry = {
      type: 'rule',
      id: 'id-1',
      mode: 'release',
      label: '1.1 Rule id-1',
      sublabel: '1.1',
    }
    const updated = membershipWithBookmarks([entry])
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: { data: updated },
    })

    await bookmarkStore.addBookmark('rule', 'id-1')

    expect(contentSource.writes('patch')).toContainEqual(
      expect.objectContaining({
        method: 'patch',
        url: '/me/memberships/sys1',
        body: { config: { bookmarks: [entry] } },
      }),
    )
    expect(bookmarkStore.bookmarks).toEqual([entry])
    expect(membershipStore.membership?.config?.bookmarks).toEqual([entry])
  })

  it('does not duplicate an existing bookmark of the same type and id', async () => {
    const { bookmarkStore } = await setup([{ type: 'rule', id: 'id-1', mode: 'release' }])
    await seedResolvedContent()

    await bookmarkStore.addBookmark('rule', 'id-1')

    expect(contentSource.writes('patch')).toHaveLength(0)
  })

  it('removes a bookmark by type, id and mode', async () => {
    const { bookmarkStore } = await setup([
      { type: 'rule', id: 'r1', mode: 'release' },
      { type: 'rule', id: 'id-1', mode: 'release' },
    ])
    const updated = membershipWithBookmarks([{ type: 'rule', id: 'r1', mode: 'release' }])
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: { data: updated },
    })

    await bookmarkStore.removeBookmark('rule', 'id-1', 'release')

    expect(contentSource.writes('patch')).toContainEqual(
      expect.objectContaining({
        method: 'patch',
        url: '/me/memberships/sys1',
        body: { config: { bookmarks: [{ type: 'rule', id: 'r1', mode: 'release' }] } },
      }),
    )
    expect(bookmarkStore.bookmarks).toEqual([{ type: 'rule', id: 'r1', mode: 'release' }])
  })

  it('does not queue or send bookmark changes in a signed-out or offline reader', async () => {
    const { bookmarkStore } = await setup([{ type: 'rule', id: 'r1', mode: 'release' }])
    await seedResolvedContent()
    useContentStore().setLocalReader(true)

    await bookmarkStore.addBookmark('rule', 'id-1')
    await bookmarkStore.removeBookmark('rule', 'r1', 'release')

    expect(contentSource.writes('patch')).toHaveLength(0)
  })

  it('reports isBookmarked per mode', async () => {
    const { bookmarkStore } = await setup([
      { type: 'rule', id: 'r1', mode: 'release' },
      { type: 'rule', id: 'id-1', mode: 'draft' },
    ])

    expect(bookmarkStore.isBookmarked('rule', 'r1', 'release')).toBe(true)
    expect(bookmarkStore.isBookmarked('rule', 'id-1', 'draft')).toBe(true)
    expect(bookmarkStore.isBookmarked('rule', 'id-1', 'release')).toBe(false)
    expect(bookmarkStore.isBookmarked('rule', 'r1', 'draft')).toBe(false)
  })

  it('resolves rule bookmarks to their number and title', async () => {
    const { bookmarkStore } = await setup([{ type: 'rule', id: 'r1' }])
    await seedResolvedContent()

    const resolved = bookmarkStore.resolvedBookmarks
    expect(resolved).toHaveLength(1)
    expect(resolved[0]?.label).toBe('1.1 Rule r1')
    expect(resolved[0]?.sublabel).toBe('1.1')
    expect(resolved[0]?.available).toBe(true)
  })

  it('marks a released target available and a missing target unavailable', async () => {
    const { bookmarkStore } = await setup([
      { type: 'rule', id: 'r1' },
      { type: 'rule', id: 'missing' },
    ])
    await seedResolvedContent()

    const available = bookmarkStore.resolvedBookmarks.find((b) => b.entry.id === 'r1')
    const missing = bookmarkStore.resolvedBookmarks.find((b) => b.entry.id === 'missing')

    expect(available?.available).toBe(true)
    expect(available?.label).toBe('1.1 Rule r1')
    expect(missing?.available).toBe(false)
    expect(missing?.label).toBe('Unavailable bookmark')
    expect(missing?.label).not.toBe('missing')
  })

  it('keeps a bookmark to a loaded inactive module available', async () => {
    const { bookmarkStore } = await setup([{ type: 'rule', id: 'exp-1', mode: 'release' }])
    await contentSource.seedSystem({
      modules: [
        { id: 'core', permissions: releasedReader },
        { id: 'exp', permissions: releasedReader, isCore: false, sortOrder: 1 },
      ],
    })
    useMembershipStore().setMembership(
      'sys1',
      membershipWithBookmarks([{ type: 'rule', id: 'exp-1', mode: 'release' }], {
        selected_module_id: 'core',
      }),
    )
    contentSource.seedManifest([
      { moduleId: 'core', versionId: 'v1' },
      { moduleId: 'exp', versionId: 'v1' },
    ])
    await useContentStore().fetchManifest('sys1')
    await seedReleasedCopy('core', [makeRule('core-1', { module_id: 'core' })])
    await seedReleasedCopy('exp', [
      makeRule('exp-1', { module_id: 'exp', number: 'E.1', title: 'Expansion Rule' }),
    ])
    const contentStore = useContentStore()

    const resolved = bookmarkStore.resolvedBookmarks[0]

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    expect(resolved?.available).toBe(true)
    expect(resolved?.label).toBe('E.1 Expansion Rule')
    expect(contentStore.isRuleAvailable('exp-1')).toBe(true)
  })

  it('treats draft targets present in the draft source as available', async () => {
    const { bookmarkStore } = await setup([{ type: 'rule', id: 'r1', mode: 'draft' }])
    await seedResolvedContent(true)

    expect(bookmarkStore.resolvedBookmarks[0]?.available).toBe(true)
    expect(bookmarkStore.resolvedBookmarks[0]?.mode).toBe('draft')
  })

  it('keeps draft and released entries together in one ordered list', async () => {
    const { bookmarkStore } = await setup([
      { type: 'rule', id: 'id-1', mode: 'draft' },
      { type: 'rule', id: 'r1', mode: 'release' },
    ])
    await seedResolvedContent(true)

    expect(bookmarkStore.resolvedBookmarks.map((b) => [b.entry.id, b.mode])).toEqual([
      ['id-1', 'draft'],
      ['r1', 'release'],
    ])
  })

  it('refuses to add a bookmark whose target is not loaded', async () => {
    const { bookmarkStore } = await setup()
    await seedResolvedContent()

    await bookmarkStore.addBookmark('rule', 'missing')

    expect(contentSource.writes('patch')).toHaveLength(0)
    expect(bookmarkStore.bookmarks).toEqual([])
  })

  it('adds a draft bookmark while the module serves draft content', async () => {
    const { bookmarkStore } = await setup()
    await seedResolvedContent(true)
    const entry: BookmarkEntry = {
      type: 'rule',
      id: 'r1',
      mode: 'draft',
      label: '1.1 Rule r1',
      sublabel: '1.1',
    }
    const updated = membershipWithBookmarks([entry])
    contentSource.respondTo('patch', '/me/memberships/sys1', {
      ok: true,
      data: { data: updated },
    })

    await bookmarkStore.addBookmark('rule', 'r1')

    expect(contentSource.writes('patch')).toContainEqual(
      expect.objectContaining({
        method: 'patch',
        url: '/me/memberships/sys1',
        body: { config: { bookmarks: [entry] } },
      }),
    )
    expect(bookmarkStore.bookmarks).toEqual([entry])
  })
})
