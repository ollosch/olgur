<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Rule } from '@/types/domain'
import { useLeftPanelStore, type PanelTab } from '@/stores/leftPanel'
import { useContentStore } from '@/stores/content'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ChevronRight, ChevronDown, Bookmark, History, Pin, PinOff, X, TreePine, NotebookText } from '@lucide/vue'
import RuleTreeNode from '@/components/systems/RuleTreeNode.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'
import VersionStatusBadge from '@/components/versions/VersionStatusBadge.vue'

const route = useRoute()
const router = useRouter()
const panelStore = useLeftPanelStore()
const contentStore = useContentStore()

const focusTarget = computed(() => panelStore.open)
const overlaySurface = computed(() => panelStore.surface === 'overlay')
const selectedRule = computed((): Rule | null => {
  const ruleId = route.params['ruleId'] as string | undefined
  if (!ruleId) return null
  return contentStore.rulesById.get(ruleId) ?? null
})

function selectRule(rule: Rule): void {
  const systemId = route.params['systemId'] as string
  router.push({ name: 'system-rule', params: { systemId, ruleId: rule.id } })
  panelStore.closeOverlay()
}

// ---------------------------------------------------------------------------
// Tree container ref for focus/scroll queries
// ---------------------------------------------------------------------------

const treeContainerRef = ref<HTMLElement | null>(null)
const treeScrollRef = ref<HTMLElement | null>(null)

function getTreeViewport(): HTMLElement | null {
  return treeScrollRef.value?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null
}

function getTreeNodes(): HTMLElement[] {
  if (!treeContainerRef.value) return []
  return Array.from(treeContainerRef.value.querySelectorAll<HTMLElement>('button[data-tree-node]'))
}

// ---------------------------------------------------------------------------
// Tree scroll restoration across close/reopen and docked/overlay surfaces
// ---------------------------------------------------------------------------

function saveTreeScroll(): void {
  const viewport = getTreeViewport()
  if (viewport) panelStore.treeScrollTop = viewport.scrollTop
}

function restoreTreeScroll(): void {
  const viewport = getTreeViewport()
  if (viewport) viewport.scrollTop = panelStore.treeScrollTop
}

onMounted(restoreTreeScroll)

// Restore only when the Tree is actually visible: the panel cannot apply
// scrollTop until it opens or the tab switches back.
watch(
  () => [focusTarget.value, panelStore.activeTab] as const,
  ([isFocusTarget, tab]) => {
    if (isFocusTarget && tab === 'tree') restoreTreeScroll()
  },
  { flush: 'post' },
)

// ---------------------------------------------------------------------------
// ↑ / ↓ keyboard navigation within the tree
// ---------------------------------------------------------------------------

function onTreeKeyDown(e: KeyboardEvent): void {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  const nodes = getTreeNodes()
  if (nodes.length === 0) return
  const focused = document.activeElement as HTMLElement | null
  const idx = focused ? nodes.indexOf(focused) : -1
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    const target = idx > 0 ? nodes[idx - 1] : nodes[nodes.length - 1]
    target?.focus()
  } else {
    e.preventDefault()
    const target = idx < nodes.length - 1 ? nodes[idx + 1] : nodes[0]
    target?.focus()
  }
}

// ---------------------------------------------------------------------------
// Focus on pending request (set by SystemView after expanding ancestors)
// ---------------------------------------------------------------------------

watch(
  () => [panelStore.pendingFocusRuleId, focusTarget.value] as const,
  async ([ruleId, isFocusTarget]) => {
    if (ruleId === null || !isFocusTarget) return
    // Clear immediately so repeated same-rule focus still triggers a re-watch
    panelStore.pendingFocusRuleId = null
    await nextTick()
    const nodes = getTreeNodes()
    if (nodes.length === 0) return
    if (ruleId === '__first__') {
      nodes[0]?.focus()
      return
    }
    const target = nodes.find((n) => n.dataset['ruleId'] === ruleId)
    if (target) {
      target.focus()
      target.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  },
  { immediate: true },
)
</script>

<template>
  <Tabs :model-value="panelStore.activeTab" class="flex flex-col h-full" @update:model-value="
    (v) => {
      panelStore.activeTab = v as PanelTab
    }
  ">
    <!-- Tabs wrap instead of overflowing when the panel is pinned narrower than
         the full control row; the pin/close group stays intact and reachable. -->
    <TabsList data-test="left-panel-tablist"
      class="shrink-0 w-full h-auto min-h-9 flex-wrap rounded-none border-b border-border justify-start px-2 py-1 gap-1">
      <TabsTrigger value="tree" class="text-xs px-2 h-7" aria-label="Tree" title="Tree">
        <TreePine class="w-3 h-3" />
      </TabsTrigger>
      <TabsTrigger value="index" class="text-xs px-2 h-7" aria-label="Index" title="Index">
        <NotebookText class="w-3 h-3" />
      </TabsTrigger>
      <TabsTrigger value="bookmarks" class="text-xs px-2 h-7" aria-label="Bookmarks" title="Bookmarks">
        <Bookmark class="w-3 h-3" />
      </TabsTrigger>
      <TabsTrigger value="history" class="text-xs px-2 h-7" aria-label="History" title="History">
        <History class="w-3 h-3" />
      </TabsTrigger>
      <div data-test="left-panel-controls" class="ml-auto flex shrink-0 items-center gap-1">
        <button v-if="overlaySurface"
          class="shrink-0 w-6 h-6 flex items-center justify-center rounded transition-colors hover:bg-muted/50"
          :title="panelStore.pinned ? 'Unpin panel' : 'Pin panel'" @click.stop="panelStore.togglePin()">
          <PinOff v-if="panelStore.pinned" class="w-3 h-3 text-primary" />
          <Pin v-else class="w-3 h-3 text-muted-foreground" />
        </button>
        <button v-if="overlaySurface" data-test="left-panel-close"
          class="shrink-0 w-6 h-6 flex items-center justify-center rounded transition-colors hover:bg-muted/50"
          title="Close panel" @click.stop="panelStore.close()">
          <X class="w-3 h-3 text-muted-foreground" />
        </button>
      </div>
    </TabsList>

    <!-- Tree tab -->
    <TabsContent value="tree" class="flex-1 overflow-hidden mt-0">
      <div ref="treeScrollRef" class="h-full" @scroll.capture="saveTreeScroll">
      <ScrollArea class="h-full">
        <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
        <div ref="treeContainerRef" class="py-4" data-tree-container @keydown="onTreeKeyDown">
          <!-- Flat tree for systems with globally unique rule numbers -->
          <template v-if="contentStore.globalRuleNumbers">
            <RuleTreeNode v-for="rule in contentStore.flatRootRules" :key="rule.id" :rule="rule"
              :children-map="contentStore.childrenMap" :selected-id="selectedRule?.id ?? null" :depth="1"
              @select="selectRule" />
          </template>

          <!-- Per-module tree otherwise -->
          <template v-else>
            <div v-for="mod in contentStore.activeModules" :key="mod.id" class="mb-2">
              <button class="w-full flex items-center gap-2 px-4 py-2 hover:bg-muted/30 transition-colors text-left"
                @click="panelStore.toggleModule(mod.id)">
                <component :is="panelStore.expandedModuleIds.has(mod.id) ? ChevronDown : ChevronRight"
                  class="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span class="text-xs text-primary font-semibold uppercase tracking-wide">
                  {{ mod.name }}
                  <VersionStatusBadge :module-id="mod.id" />
                </span>
              </button>

              <div v-if="panelStore.expandedModuleIds.has(mod.id)">
                <RuleTreeNode v-for="rule in contentStore.rootRulesFor(mod.id)" :key="rule.id" :rule="rule"
                  :children-map="contentStore.childrenMap" :selected-id="selectedRule?.id ?? null" :depth="1"
                  @select="selectRule" />
              </div>
            </div>
          </template>

          <div v-if="contentStore.activeModules.length === 0" class="px-4 text-xs text-muted-foreground">
            No active modules.
          </div>
        </div>
      </ScrollArea>
      </div>
    </TabsContent>

    <!-- Index tab -->
    <TabsContent value="index" class="flex-1 overflow-hidden mt-0">
      <IndexTab :focus-target="focusTarget" @select-rule="selectRule" />
    </TabsContent>

    <!-- Bookmarks tab -->
    <TabsContent value="bookmarks" class="flex-1 overflow-hidden mt-0">
      <BookmarksTab :focus-target="focusTarget" />
    </TabsContent>

    <!-- History tab -->
    <TabsContent value="history" class="flex-1 overflow-hidden mt-0">
      <HistoryTab :focus-target="focusTarget" />
    </TabsContent>
  </Tabs>
</template>
