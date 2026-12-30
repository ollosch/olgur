<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLeftPanelStore, type PanelTab } from '@/stores/leftPanel'
import { useContentStore } from '@/stores/content'
import { usePanelFocus } from '@/composables/usePanelFocus'
import { useRuleSelection } from '@/composables/useRuleSelection'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ChevronRight, ChevronDown, Bookmark, History, Pin, PinOff, Plus, X, TreePine, NotebookText } from '@lucide/vue'
import type { Rule } from '@/types/domain'
import CreateRuleDialog from '@/components/systems/CreateRuleDialog.vue'
import RuleTreeNode from '@/components/systems/RuleTreeNode.vue'
import IndexTab from '@/components/systems/IndexTab.vue'
import HistoryTab from '@/components/systems/HistoryTab.vue'
import BookmarksTab from '@/components/systems/BookmarksTab.vue'

const panelStore = useLeftPanelStore()
const contentStore = useContentStore()
const { selectedRule, selectRule } = useRuleSelection()

const focusTarget = computed(() => panelStore.visibility !== 'hidden')
const treeFocusTarget = computed(
  () => panelStore.visibility !== 'hidden' && panelStore.activeTab === 'tree',
)
const showPinControl = computed(() => panelStore.screenSize === 'small')
const overlaySurface = computed(() => panelStore.visibility === 'hover')

// ---------------------------------------------------------------------------
// Root-Level Rule creation
// ---------------------------------------------------------------------------

const createDialogOpen = ref(false)
const createModuleId = ref<string | null>(null)

const rootCreateModules = computed(() =>
  contentStore.activeModules.filter((mod) => contentStore.canEditContent(mod.id)),
)

function canCreateInModule(moduleId: string): boolean {
  return contentStore.canEditContent(moduleId)
}

function openCreateRule(moduleId: string): void {
  createModuleId.value = moduleId
  createDialogOpen.value = true
}

function handleRuleCreated(rule: Rule): void {
  if (createModuleId.value) panelStore.expandedModuleIds.add(createModuleId.value)
  selectRule(rule)
}

// ---------------------------------------------------------------------------
// Tree container ref for focus/scroll queries
// ---------------------------------------------------------------------------

const treeContainerRef = ref<HTMLElement | null>(null)
const treeScrollRef = ref<HTMLElement | null>(null)

function getTreeViewport(): HTMLElement | null {
  return treeScrollRef.value?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null
}

const {
  onKeyDown: onTreeKeyDown,
  focusFirst: focusFirstTreeNode,
  focusEntry: focusTreeNode,
} = usePanelFocus({
  container: treeContainerRef,
  active: treeFocusTarget,
  entrySelector: 'button[data-tree-node]',
})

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
// Focus on pending request (set by SystemView after expanding ancestors)
// ---------------------------------------------------------------------------

watch(
  () => [panelStore.pendingFocusRuleId, focusTarget.value] as const,
  async ([ruleId, isFocusTarget]) => {
    if (ruleId === null || !isFocusTarget) return
    // Clear immediately so repeated same-rule focus still triggers a re-watch
    panelStore.pendingFocusRuleId = null
    await nextTick()
    if (ruleId === '__first__') {
      focusFirstTreeNode()
      return
    }
    const target = focusTreeNode((node) => node.dataset['ruleId'] === ruleId)
    target?.scrollIntoView({ block: 'center', inline: 'nearest' })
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
        <button v-if="showPinControl"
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
            <div v-if="rootCreateModules.length > 0" data-test="root-rule-actions"
              class="flex flex-col gap-0.5 px-3 pb-2">
              <button v-for="mod in rootCreateModules" :key="mod.id" type="button"
                class="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors"
                title="Add root rule" :aria-label="`Add root rule to ${mod.name}`"
                :data-module-id="mod.id" data-test="add-root-rule" @click="openCreateRule(mod.id)">
                <Plus class="w-3 h-3 shrink-0" />
                <span class="truncate">{{ mod.name }}</span>
              </button>
            </div>
            <RuleTreeNode v-for="rule in contentStore.flatRootRules" :key="rule.id" :rule="rule"
              :children-map="contentStore.childrenMap" :selected-id="selectedRule?.id ?? null" :depth="1"
              @select="selectRule" />
          </template>

          <!-- Per-module tree otherwise -->
          <template v-else>
            <div v-for="mod in contentStore.activeModules" :key="mod.id" class="mb-2">
              <div class="flex items-center pr-2">
                <button class="flex-1 flex items-center gap-2 px-4 py-2 hover:bg-muted/30 transition-colors text-left"
                  @click="panelStore.toggleModule(mod.id)">
                  <component :is="panelStore.expandedModuleIds.has(mod.id) ? ChevronDown : ChevronRight"
                    class="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span class="text-xs text-primary font-semibold uppercase tracking-wide">
                    {{ mod.name }}
                  </span>
                </button>
                <button v-if="canCreateInModule(mod.id)" type="button"
                  class="shrink-0 p-1 rounded hover:bg-muted/40 transition-colors"
                  title="Add root rule" :aria-label="`Add root rule to ${mod.name}`"
                  :data-module-id="mod.id" data-test="add-root-rule" @click="openCreateRule(mod.id)">
                  <Plus class="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              </div>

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

  <CreateRuleDialog
    v-if="createModuleId && createDialogOpen"
    :open="createDialogOpen"
    :module-id="createModuleId"
    :default-parent-id="null"
    @update:open="createDialogOpen = $event"
    @created="handleRuleCreated"
  />
</template>
