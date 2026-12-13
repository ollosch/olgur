import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
import { useReaderContextStore } from '@/stores/readerContext'
import { useApi } from '@/composables/useApi'
import type { ApiResource, BookmarkEntry, ContentMode, Membership, Rule } from '@/types/domain'

export interface ResolvedBookmark {
  entry: BookmarkEntry
  mode: ContentMode
  label: string
  sublabel: string | null
  sortKey: string
  available: boolean
  isCurrentMode: boolean
}

const UNAVAILABLE_LABEL = 'Unavailable bookmark'

function modeOf(entry: BookmarkEntry): ContentMode {
  return entry.mode ?? 'release'
}

export const useBookmarkStore = defineStore('bookmarks', () => {
  const authStore = useAuthStore()
  const systemStore = useSystemStore()
  const membershipStore = useMembershipStore()
  const contentStore = useContentStore()
  const readerContextStore = useReaderContextStore()
  const { patch } = useApi()

  /**
   * Bookmarks shown in the active reader session first, then the current
   * membership config, then the device's last saved copy. The session copy
   * keeps the open list stable when a membership response arrives after sign-in
   * or reconnect.
   */
  const bookmarks = computed((): BookmarkEntry[] => {
    const systemId = systemStore.currentSystem?.id ?? null
    const sessionBookmarks = readerContextStore.sessionBookmarks(systemId)
    if (sessionBookmarks !== undefined) return sessionBookmarks

    const membership = membershipStore.membership
    if (membership) return membership.config?.bookmarks ?? []
    return readerContextStore.bookmarks(systemId)
  })

  function targetFor(entry: BookmarkEntry): Rule | undefined {
    return contentStore.rulesById.get(entry.id)
  }

  function labelParts(
    entry: BookmarkEntry,
    target: Rule | undefined,
  ): {
    label: string
    sublabel: string | null
  } {
    if (target) {
      return { label: `${target.number} ${target.title}`, sublabel: target.number }
    }

    if (entry.label) {
      return { label: entry.label, sublabel: entry.sublabel ?? null }
    }

    return { label: UNAVAILABLE_LABEL, sublabel: null }
  }

  const resolvedBookmarks = computed((): ResolvedBookmark[] => {
    const readOnly = contentStore.readOnly
    const resolved = bookmarks.value.map((entry): ResolvedBookmark => {
      const target = targetFor(entry)
      const mode = modeOf(entry)
      const currentMode = target
        ? contentStore.contentModeFor(target.module_id)
        : contentStore.effectiveViewMode
      const isCurrentMode = mode === currentMode
      // A read-only reader cannot switch sources. Only a bookmark that is
      // already available in the cached source is usable; content from the
      // other source stays listed but disabled and is never loaded cold.
      let available: boolean
      if (readOnly) available = isCurrentMode && target !== undefined
      else available = isCurrentMode ? target !== undefined : true
      const { label, sublabel } = labelParts(entry, target)

      return {
        entry,
        mode,
        label,
        sublabel,
        sortKey: sublabel ?? label,
        available,
        isCurrentMode,
      }
    })

    return resolved.sort((a, b) => a.sortKey.localeCompare(b.sortKey))
  })

  function isBookmarked(type: BookmarkEntry['type'], id: string, mode: ContentMode): boolean {
    return bookmarks.value.some((b) => b.type === type && b.id === id && modeOf(b) === mode)
  }

  function targetModuleId(id: string): string | null {
    return contentStore.rulesById.get(id)?.module_id ?? null
  }

  function sameBookmark(entry: BookmarkEntry, type: BookmarkEntry['type'], id: string): boolean {
    return entry.type === type && entry.id === id
  }

  /**
   * Load the current account's membership before a bookmark mutation. Signing
   * in while reading a device copy may not have fetched it yet, and a stale
   * membership from a previous account must never be patched.
   */
  async function currentMembership(systemId: string): Promise<Membership | null> {
    const userId = authStore.user?.id
    let membership = membershipStore.membership
    if (!membership || (userId !== undefined && membership.user_id !== userId)) {
      await membershipStore.refreshMembership(systemId)
      membership = membershipStore.membership
    }
    if (!membership) return null
    if (userId !== undefined && membership.user_id !== userId) return null
    return membership
  }

  async function addBookmark(type: BookmarkEntry['type'], id: string): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId || contentStore.readOnly) return

    const target = targetFor({ type, id })
    const moduleId = targetModuleId(id)
    if (!target || !moduleId) return

    const membership = await currentMembership(systemId)
    if (!membership) return

    const mode = contentStore.contentModeFor(moduleId)
    const activeBookmarks = bookmarks.value
    if (activeBookmarks.some((b) => sameBookmark(b, type, id) && modeOf(b) === mode)) return

    const { label, sublabel } = labelParts({ type, id }, target)
    const entry: BookmarkEntry = { type, id, mode, label, sublabel }

    // Update the account's list from its own copy; never replace it with the
    // device/session list, which may belong to earlier signed-out reading.
    const accountBookmarks = membership.config?.bookmarks ?? []
    const accountHasEntry = accountBookmarks.some(
      (bookmark) => sameBookmark(bookmark, type, id) && modeOf(bookmark) === mode,
    )
    if (!accountHasEntry) {
      const updated = [...accountBookmarks, entry]
      if (!(await _patchConfig(systemId, membership, updated))) return
    }

    // The explicit action updates the active session and device copy while
    // keeping the rest of the current reader's list intact.
    readerContextStore.setBookmarks(systemId, [...activeBookmarks, entry])
  }

  async function removeBookmark(
    type: BookmarkEntry['type'],
    id: string,
    mode: ContentMode,
  ): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId || contentStore.readOnly) return

    const membership = await currentMembership(systemId)
    if (!membership) return

    const activeBookmarks = bookmarks.value
    const accountBookmarks = membership.config?.bookmarks ?? []
    const accountHasEntry = accountBookmarks.some(
      (bookmark) => sameBookmark(bookmark, type, id) && modeOf(bookmark) === mode,
    )
    if (accountHasEntry) {
      const updated = accountBookmarks.filter(
        (bookmark) => !(sameBookmark(bookmark, type, id) && modeOf(bookmark) === mode),
      )
      if (!(await _patchConfig(systemId, membership, updated))) return
    }

    readerContextStore.setBookmarks(
      systemId,
      activeBookmarks.filter(
        (bookmark) => !(sameBookmark(bookmark, type, id) && modeOf(bookmark) === mode),
      ),
    )
  }

  async function _patchConfig(
    systemId: string,
    membership: Membership,
    updatedBookmarks: BookmarkEntry[],
  ): Promise<boolean> {
    const userId = authStore.user?.id
    if (userId !== undefined && membership.user_id !== userId) return false

    const newConfig = {
      ...membership.config,
      bookmarks: updatedBookmarks,
    }

    const result = await patch<ApiResource<Membership>, { config: typeof newConfig }>(
      `/me/memberships/${systemId}`,
      { config: newConfig },
    )

    if (!result.ok) return false
    const currentUserId = authStore.user?.id
    if (
      currentUserId !== undefined &&
      (membership.user_id !== currentUserId || result.data.data.user_id !== currentUserId)
    ) {
      return false
    }
    membershipStore.setMembership(systemId, result.data.data)
    return true
  }

  return {
    bookmarks,
    resolvedBookmarks,
    isBookmarked,
    addBookmark,
    removeBookmark,
  }
})
