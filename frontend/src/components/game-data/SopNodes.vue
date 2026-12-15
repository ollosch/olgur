<script setup lang="ts">
import { ref } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import {
  SOP_LIST_DELIMITERS,
  SOP_LIST_SEPARATOR,
  isGroupNode,
  isLinksNode,
  isListNode,
  isNodeDisplayed,
  isRuleNode,
  isTextNode,
  linksHasLabel,
  linksLabelSeparator,
  linksSeparator,
  ruleLinkToken,
  visibleLinkRefs,
  visibleListItems,
  type SopVisibilityContext,
} from '@/lib/sopContent'
import type { SopListNode, SopNestedListMode, SopNode } from '@/types/sop'

defineOptions({ name: 'SopNodes' })

defineProps<{
  nodes: SopNode[]
  visibility: SopVisibilityContext
  moduleId: string | null
  nestedListMode: SopNestedListMode
}>()

const openLists = ref<Set<number>>(new Set())

function isOpen(index: number): boolean {
  return openLists.value.has(index)
}

function setOpen(index: number, open: boolean): void {
  const next = new Set(openLists.value)
  if (open) next.add(index)
  else next.delete(index)
  openLists.value = next
}

/** Clicking the trigger opens the list; pointer and focus leaving close it. */
function openList(index: number): void {
  setOpen(index, true)
}

/** Only multi-item brace lists become popups; every other list stays inline. */
function usesListPopup(
  node: SopListNode,
  mode: SopNestedListMode,
  visibility: SopVisibilityContext,
): boolean {
  return (
    mode === 'popup' &&
    node.delimiter === 'brace' &&
    visibleListItems(node, visibility).length > 1
  )
}
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <template v-if="isNodeDisplayed(node, visibility)">
      <RuleContent v-if="isTextNode(node)" :content="node.content" :module-id="moduleId" />

      <span v-else-if="isGroupNode(node)" data-sop-group>
        <SopNodes
          :nodes="node.nodes"
          :visibility="visibility"
          :module-id="moduleId"
          :nested-list-mode="nestedListMode"
        />
      </span>

      <RuleContent
        v-else-if="isRuleNode(node)"
        data-sop-rule
        :content="ruleLinkToken(node.ref)"
        :module-id="moduleId"
      />

      <span v-else-if="isLinksNode(node)" data-sop-links>
        <template
          v-for="(ref, refIndex) in visibleLinkRefs(node, visibility)"
          :key="`${ref.ref}-${refIndex}`"
        >
          <template v-if="refIndex === 0">
            <span v-if="linksHasLabel(node)" data-sop-links-label>{{ node.label }}</span>
            <span v-if="linksHasLabel(node)" data-sop-links-label-separator>{{
              linksLabelSeparator(node)
            }}</span>
          </template>
          <span v-else data-sop-links-separator>{{ linksSeparator(node) }}</span>
          <RuleContent :content="ruleLinkToken(ref.ref)" :module-id="moduleId" />
        </template>
      </span>

      <template v-else-if="isListNode(node)">
        <span v-if="!usesListPopup(node, nestedListMode, visibility)" data-sop-nested-list="inline">
          <template v-for="(item, itemIndex) in visibleListItems(node, visibility)" :key="itemIndex">
            <span v-if="itemIndex === 0" data-sop-list-open>{{
              SOP_LIST_DELIMITERS[node.delimiter].open
            }}</span>
            <span v-else data-sop-list-separator>{{ SOP_LIST_SEPARATOR }}</span>
            <SopNodes
              :nodes="item"
              :visibility="visibility"
              :module-id="moduleId"
              :nested-list-mode="nestedListMode"
            />
          </template>
          <span data-sop-list-close>{{ SOP_LIST_DELIMITERS[node.delimiter].close }}</span>
        </span>

        <span
          v-else
          class="relative inline-block"
          data-sop-nested-list="popup"
          @mouseenter="setOpen(index, true)"
          @mouseleave="setOpen(index, false)"
        >
          <button
            type="button"
            data-sop-list-trigger
            :aria-expanded="isOpen(index)"
            aria-label="Show nested list"
            class="inline-flex items-center rounded border border-border bg-muted/60 px-1 text-[10px] font-semibold leading-4 text-muted-foreground hover:bg-muted hover:text-foreground"
            @mouseenter="setOpen(index, true)"
            @click.stop="openList(index)"
            @focus="setOpen(index, true)"
            @blur="setOpen(index, false)"
            @keydown.escape="setOpen(index, false)"
          >
            …
          </button>
          <span
            v-if="isOpen(index)"
            data-sop-list-panel
            class="absolute left-0 top-full z-50 mt-1 block min-w-48 rounded-md border border-border bg-popover p-2 text-sm text-popover-foreground shadow-md"
          >
            <span
              v-for="(item, itemIndex) in visibleListItems(node, visibility)"
              :key="itemIndex"
              class="block"
            >
              <SopNodes
                :nodes="item"
                :visibility="visibility"
                :module-id="moduleId"
                :nested-list-mode="nestedListMode"
              />
            </span>
          </span>
        </span>
      </template>
    </template>
  </template>
</template>
