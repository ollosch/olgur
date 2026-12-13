import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'

// ─── Mock useApi for all stores that import it ────────────────────────────────
const mockGet = vi.fn()
const mockPost = vi.fn()
const mockDel = vi.fn()
const mockPatch = vi.fn()
const mockPut = vi.fn()
const mockLoading = ref(false)

vi.mock('@/composables/useApi', () => ({
  useApi: vi.fn(() => ({
    get: mockGet,
    post: mockPost,
    del: mockDel,
    patch: mockPatch,
    put: mockPut,
    loading: mockLoading,
  })),
}))

import { useBookmarkStore } from '@/stores/bookmarks'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
import type { System, Membership, BookmarkEntry, Module, Rule } from '@/types/domain'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeSystem(id: string): System {
  return {
    id,
    slug: id,
    name: `System ${id}`,
    description: null,
    config: {
      global_rule_numbers: true,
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

function makeMembership(systemId: string): Membership {
  return {
    id: 'mem1',
    system_id: systemId,
    user_id: 'user1',
    admin: false,
    config: { bookmarks: [] },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeMembershipWithBookmarks(systemId: string, bookmarks: BookmarkEntry[]): Membership {
  return { ...makeMembership(systemId), config: { bookmarks } }
}

function makeModule(id: string, draft = false): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: true,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': draft,
      'content.view_released': !draft,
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

function makeRule(id: string, moduleId: string): Rule {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    number: '1.1',
    title: `Rule ${id}`,
    content: '',
    sort_order: 0,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

// ─────────────────────────────────────────────────────────────────────────────

describe('useBookmarkStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockGet.mockReset()
    mockPost.mockReset()
    mockDel.mockReset()
    mockPatch.mockReset()
    mockPut.mockReset()
  })

  function setup(bookmarks: BookmarkEntry[] = []) {
    const systemStore = useSystemStore()
    systemStore.currentSystem = makeSystem('sys1')
    const membershipStore = useMembershipStore()
    membershipStore.setMembership('sys1', makeMembershipWithBookmarks('sys1', bookmarks))
    const bookmarkStore = useBookmarkStore()
    return { systemStore, membershipStore, bookmarkStore }
  }

  function seedResolvedContent(draft = false): void {
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = [makeModule('mod1', draft)]
    const contentStore = useContentStore()
    contentStore.rulesByModule['mod1'] = [makeRule('id-1', 'mod1'), makeRule('r1', 'mod1')]
    contentStore.indexEntriesByModule['mod1'] = []
  }

  it('round-trips a rule bookmark through the membership config', async () => {
    const { membershipStore, bookmarkStore } = setup()
    seedResolvedContent()
    const entry: BookmarkEntry = {
      type: 'rule',
      id: 'id-1',
      mode: 'release',
      label: '1.1 Rule id-1',
      sublabel: '1.1',
    }
    const updated = makeMembershipWithBookmarks('sys1', [entry])
    mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

    await bookmarkStore.addBookmark('rule', 'id-1')

    expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
      config: { bookmarks: [entry] },
    })
    expect(bookmarkStore.bookmarks).toEqual([entry])
    expect(membershipStore.membership?.config?.bookmarks).toEqual([entry])
  })

  it('does not duplicate an existing bookmark of the same type and id', async () => {
    const { bookmarkStore } = setup([{ type: 'rule', id: 'id-1', mode: 'release' }])
    seedResolvedContent()

    await bookmarkStore.addBookmark('rule', 'id-1')

    expect(mockPatch).not.toHaveBeenCalled()
  })

  it('removes a bookmark by type, id and mode', async () => {
    const { bookmarkStore } = setup([
      { type: 'rule', id: 'r1', mode: 'release' },
      { type: 'rule', id: 'id-1', mode: 'release' },
    ])
    const updated = makeMembershipWithBookmarks('sys1', [
      { type: 'rule', id: 'r1', mode: 'release' },
    ])
    mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

    await bookmarkStore.removeBookmark('rule', 'id-1', 'release')

    expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
      config: { bookmarks: [{ type: 'rule', id: 'r1', mode: 'release' }] },
    })
    expect(bookmarkStore.bookmarks).toEqual([{ type: 'rule', id: 'r1', mode: 'release' }])
  })

  it('does not queue or send bookmark changes in a signed-out or offline reader', async () => {
    const { bookmarkStore } = setup([{ type: 'rule', id: 'r1', mode: 'release' }])
    seedResolvedContent()
    useContentStore().setLocalReader(true)

    await bookmarkStore.addBookmark('rule', 'id-1')
    await bookmarkStore.removeBookmark('rule', 'r1', 'release')

    expect(mockPatch).not.toHaveBeenCalled()
  })

  it('reports isBookmarked per mode', () => {
    const { bookmarkStore } = setup([
      { type: 'rule', id: 'r1', mode: 'release' },
      { type: 'rule', id: 'id-1', mode: 'draft' },
    ])

    expect(bookmarkStore.isBookmarked('rule', 'r1', 'release')).toBe(true)
    expect(bookmarkStore.isBookmarked('rule', 'id-1', 'draft')).toBe(true)
    expect(bookmarkStore.isBookmarked('rule', 'id-1', 'release')).toBe(false)
    expect(bookmarkStore.isBookmarked('rule', 'r1', 'draft')).toBe(false)
  })

  it('resolves rule bookmarks to their number and title', () => {
    const { bookmarkStore } = setup([{ type: 'rule', id: 'r1' }])
    seedResolvedContent()

    const resolved = bookmarkStore.resolvedBookmarks
    expect(resolved).toHaveLength(1)
    expect(resolved[0]?.label).toBe('1.1 Rule r1')
    expect(resolved[0]?.sublabel).toBe('1.1')
    expect(resolved[0]?.available).toBe(true)
  })

  it('marks a released target available and a missing target unavailable', () => {
    const { bookmarkStore } = setup([
      { type: 'rule', id: 'r1' },
      { type: 'rule', id: 'missing' },
    ])
    seedResolvedContent()

    const available = bookmarkStore.resolvedBookmarks.find((b) => b.entry.id === 'r1')
    const missing = bookmarkStore.resolvedBookmarks.find((b) => b.entry.id === 'missing')

    expect(available?.available).toBe(true)
    expect(available?.label).toBe('1.1 Rule r1')
    expect(missing?.available).toBe(false)
    expect(missing?.label).toBe('Unavailable bookmark')
    expect(missing?.label).not.toBe('missing')
  })

  it('keeps a bookmark to a loaded inactive module available', () => {
    const { bookmarkStore } = setup([{ type: 'rule', id: 'exp-1', mode: 'release' }])
    const systemStore = useSystemStore()
    systemStore.modulesBySystem['sys1'] = [
      makeModule('core'),
      { ...makeModule('exp'), is_core: false, sort_order: 1 },
    ]
    const membershipStore = useMembershipStore()
    membershipStore.setMembership('sys1', {
      ...makeMembershipWithBookmarks('sys1', [{ type: 'rule', id: 'exp-1', mode: 'release' }]),
      config: {
        bookmarks: [{ type: 'rule', id: 'exp-1', mode: 'release' }],
        selected_module_id: 'core',
      },
    })
    const contentStore = useContentStore()
    contentStore.rulesByModule['core'] = [makeRule('core-1', 'core')]
    contentStore.rulesByModule['exp'] = [
      { ...makeRule('exp-1', 'exp'), number: 'E.1', title: 'Expansion Rule' },
    ]

    const resolved = bookmarkStore.resolvedBookmarks[0]

    expect(contentStore.activeModules.map((m) => m.id)).toEqual(['core'])
    expect(resolved?.available).toBe(true)
    expect(resolved?.label).toBe('E.1 Expansion Rule')
    expect(contentStore.isRuleAvailable('exp-1')).toBe(true)
  })

  it('treats draft targets present in the draft source as available', () => {
    const { bookmarkStore } = setup([{ type: 'rule', id: 'r1', mode: 'draft' }])
    seedResolvedContent(true)

    expect(bookmarkStore.resolvedBookmarks[0]?.available).toBe(true)
    expect(bookmarkStore.resolvedBookmarks[0]?.mode).toBe('draft')
  })

  it('keeps draft and released entries together in one ordered list', () => {
    const { bookmarkStore } = setup([
      { type: 'rule', id: 'id-1', mode: 'draft' },
      { type: 'rule', id: 'r1', mode: 'release' },
    ])
    seedResolvedContent(true)

    expect(bookmarkStore.resolvedBookmarks.map((b) => [b.entry.id, b.mode])).toEqual([
      ['id-1', 'draft'],
      ['r1', 'release'],
    ])
  })

  it('refuses to add a bookmark whose target is not loaded', async () => {
    const { bookmarkStore } = setup()
    seedResolvedContent()

    await bookmarkStore.addBookmark('rule', 'missing')

    expect(mockPatch).not.toHaveBeenCalled()
    expect(bookmarkStore.bookmarks).toEqual([])
  })

  it('adds a draft bookmark while the module serves draft content', async () => {
    const { bookmarkStore } = setup()
    seedResolvedContent(true)
    const entry: BookmarkEntry = {
      type: 'rule',
      id: 'r1',
      mode: 'draft',
      label: '1.1 Rule r1',
      sublabel: '1.1',
    }
    const updated = makeMembershipWithBookmarks('sys1', [entry])
    mockPatch.mockResolvedValue({ ok: true, data: { data: updated } })

    await bookmarkStore.addBookmark('rule', 'r1')

    expect(mockPatch).toHaveBeenCalledWith('/me/memberships/sys1', {
      config: { bookmarks: [entry] },
    })
    expect(bookmarkStore.bookmarks).toEqual([entry])
  })
})
