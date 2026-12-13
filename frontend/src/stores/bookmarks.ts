import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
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
  const { patch } = useApi()

  /** Current bookmarks from the active membership config */
  const bookmarks = computed(
    (): BookmarkEntry[] => membershipStore.membership?.config?.bookmarks ?? [],
  )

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
    const resolved = bookmarks.value.map((entry): ResolvedBookmark => {
      const target = targetFor(entry)
      const mode = modeOf(entry)
      const currentMode = target
        ? contentStore.contentModeFor(target.module_id)
        : contentStore.effectiveViewMode
      const isCurrentMode = mode === currentMode
      const available = isCurrentMode ? target !== undefined : true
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

  async function addBookmark(type: BookmarkEntry['type'], id: string): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId || contentStore.readOnly) return

    const target = targetFor({ type, id })
    const moduleId = targetModuleId(id)
    if (!target || !moduleId) return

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
