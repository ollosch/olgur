<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useBookmarkStore } from '@/stores/bookmarks'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useContentStore } from '@/stores/content'
import { usePanelFocus } from '@/composables/usePanelFocus'
import { X } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import DraftBadge from '@/components/systems/DraftBadge.vue'
import type { ResolvedBookmark } from '@/stores/bookmarks'

interface Props {
  /** Focus the first entry when this tab is opened in the visible panel. */
  focusTarget?: boolean
}

const props = withDefaults(defineProps<Props>(), { focusTarget: false })
const bookmarkStore = useBookmarkStore()
const panelStore = useLeftPanelStore()
const contentStore = useContentStore()
const router = useRouter()
const route = useRoute()
const listRef = ref<HTMLElement | null>(null)
const { onKeyDown: onEntryKeyDown } = usePanelFocus({
  container: listRef,
  active: () => props.focusTarget,
})

function displayTitle(bookmark: ResolvedBookmark): string {
  return bookmark.sublabel ? bookmark.label.replace(bookmark.sublabel + ' ', '') : bookmark.label
}

/** Rule bookmarks resolve in the Module that owns the current copy of the Rule. */
function moduleIdFor(bookmark: ResolvedBookmark): string | undefined {
  return contentStore.rulesById.get(bookmark.entry.id)?.module_id
}

async function navigate(bookmark: ResolvedBookmark): Promise<void> {
  if (!bookmark.available) return

  // The switch owns availability, preparation, and the selected source. Only
  // its committed outcome may navigate, using the Rule id it translated.
  const outcome = await contentStore.switchViewMode(bookmark.mode, {
    openRule: { id: bookmark.entry.id, number: bookmark.sublabel ?? undefined },
  })
  if (!outcome.ok || !outcome.ruleId) return

  const systemId = route.params['systemId'] as string
  router.push({ name: 'system-rule', params: { systemId, ruleId: outcome.ruleId } })
  panelStore.closeOverlay()
}
</script>

<template>
  <ScrollArea class="h-full">
    <div ref="listRef" class="py-2">
      <div
        v-if="contentStore.readOnly && bookmarkStore.resolvedBookmarks.length > 0"
        data-test="bookmarks-readonly"
        class="px-4 pb-2 text-[11px] text-muted-foreground"
      >
        Bookmarks are read-only while signed out or offline.
      </div>

      <!-- Empty state -->
      <div
        v-if="bookmarkStore.resolvedBookmarks.length === 0"
        class="px-4 py-4 text-xs text-muted-foreground text-center"
      >
        No bookmarks yet.
      </div>

      <div
        v-for="bookmark in bookmarkStore.resolvedBookmarks"
        :key="`${bookmark.entry.type}:${bookmark.entry.id}:${bookmark.mode}`"
        class="w-full flex items-center gap-1 px-2 py-1.5 hover:bg-muted/30 transition-colors group"
        :class="{ 'opacity-60': !bookmark.available }"
      >
        <button
          data-panel-entry
          class="flex items-baseline gap-2 flex-1 min-w-0 text-left disabled:cursor-not-allowed"
          :disabled="!bookmark.available"
          :title="bookmark.available ? undefined : 'Unavailable bookmark'"
          @click="navigate(bookmark)"
          @keydown="onEntryKeyDown"
        >
          <span
            v-if="bookmark.sublabel"
            class="font-mono text-xs text-primary font-semibold shrink-0 w-12 text-right"
          >
            {{ bookmark.sublabel }}
          </span>
          <RuleContent
            class="text-xs truncate"
            :class="bookmark.available ? 'text-foreground/80' : 'text-muted-foreground italic'"
            :content="displayTitle(bookmark)"
            :module-id="moduleIdFor(bookmark)"
          />
          <DraftBadge v-if="bookmark.mode === 'draft'" />
        </button>
        <button
          v-if="!contentStore.readOnly"
          class="shrink-0 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all"
          :title="`Remove bookmark`"
          @click.stop="
            bookmarkStore.removeBookmark(bookmark.entry.type, bookmark.entry.id, bookmark.mode)
          "
        >
          <X class="w-3 h-3" />
        </button>
      </div>
    </div>
  </ScrollArea>
</template>
