import { defineStore } from 'pinia'
import { computed } from 'vue'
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
  const systemStore = useSystemStore()
  const membershipStore = useMembershipStore()
  const contentStore = useContentStore()
  const readerContextStore = useReaderContextStore()
  const { patch } = useApi()

  /**
   * Current bookmarks from the active membership config, or the device's last
   * saved copy when no membership is loaded (signed out, cold offline, or just
   * after signing in before the membership arrives).
   */
  const bookmarks = computed((): BookmarkEntry[] => {
    const membership = membershipStore.membership
    if (membership) return membership.config?.bookmarks ?? []
    return readerContextStore.bookmarks(systemStore.currentSystem?.id ?? null)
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

  /**
   * Load the current account's membership before a bookmark mutation. Signing
   * in while reading a device copy may not have fetched it yet; without it the
   * update has no server-side bookmark list to merge into.
   */
  async function ensureMembership(systemId: string): Promise<boolean> {
    if (membershipStore.membership) return true
    await membershipStore.refreshMembership(systemId)
    return membershipStore.membership !== null
  }

  async function addBookmark(type: BookmarkEntry['type'], id: string): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId || contentStore.readOnly) return

    const target = targetFor({ type, id })
    const moduleId = targetModuleId(id)
    if (!target || !moduleId) return
    if (!(await ensureMembership(systemId))) return

    const mode = contentStore.contentModeFor(moduleId)
    if (bookmarks.value.some((b) => b.type === type && b.id === id && modeOf(b) === mode)) return

    const { label, sublabel } = labelParts({ type, id }, target)
    const entry: BookmarkEntry = { type, id, mode, label, sublabel }

    const updated: BookmarkEntry[] = [...bookmarks.value, entry]
    await _patchConfig(systemId, updated)
  }

  async function removeBookmark(
    type: BookmarkEntry['type'],
    id: string,
    mode: ContentMode,
  ): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId || contentStore.readOnly) return
    if (!(await ensureMembership(systemId))) return
    const updated = bookmarks.value.filter(
      (b) => !(b.type === type && b.id === id && modeOf(b) === mode),
    )
    await _patchConfig(systemId, updated)
  }

  async function _patchConfig(systemId: string, updatedBookmarks: BookmarkEntry[]): Promise<void> {
    const membership = membershipStore.membership
    if (!membership) return

    const newConfig = {
      ...membership.config,
      bookmarks: updatedBookmarks,
    }

    const result = await patch<ApiResource<Membership>, { config: typeof newConfig }>(
      `/me/memberships/${systemId}`,
      { config: newConfig },
    )

    if (result.ok) {
      membershipStore.setMembership(systemId, result.data.data)
    }
  }

  return {
    bookmarks,
    resolvedBookmarks,
    isBookmarked,
    addBookmark,
    removeBookmark,
  }
})
