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
import type { SopNestedListMode, SopNode } from '@/types/sop'

defineOptions({ name: 'SopNodes' })

const props = defineProps<{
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

function visibleItems(node: SopNode) {
  return isListNode(node) ? visibleListItems(node, props.visibility) : []
}

function visibleRefs(node: SopNode) {
  return isLinksNode(node) ? visibleLinkRefs(node, props.visibility) : []
}

function listDelimiter(node: SopNode, side: 'open' | 'close'): string {
  if (!isListNode(node)) return ''
  return SOP_LIST_DELIMITERS[node.delimiter][side]
}

function linkLabel(node: SopNode): string {
  if (!isLinksNode(node) || !linksHasLabel(node)) return ''
  return node.label ?? ''
}

function linkLabelSeparator(node: SopNode): string {
  return isLinksNode(node) ? linksLabelSeparator(node) : ''
}

function linkSeparator(node: SopNode): string {
  return isLinksNode(node) ? linksSeparator(node) : ''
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
        <template v-for="(ref, refIndex) in visibleRefs(node)" :key="`${ref.ref}-${refIndex}`">
          <template v-if="refIndex === 0">
            <span v-if="linkLabel(node)" data-sop-links-label>{{ linkLabel(node) }}</span>
            <span v-if="linkLabel(node)" data-sop-links-label-separator>{{
              linkLabelSeparator(node)
            }}</span>
          </template>
          <span v-else data-sop-links-separator>{{ linkSeparator(node) }}</span>
          <RuleContent :content="ruleLinkToken(ref.ref)" :module-id="moduleId" />
        </template>
      </span>

      <template v-else-if="isListNode(node)">
        <span v-if="nestedListMode === 'inline'" data-sop-nested-list="inline">
          <template v-for="(item, itemIndex) in visibleItems(node)" :key="itemIndex">
            <span v-if="itemIndex === 0" data-sop-list-open>{{ listDelimiter(node, 'open') }}</span>
            <span v-else data-sop-list-separator>{{ SOP_LIST_SEPARATOR }}</span>
            <SopNodes
              :nodes="item"
              :visibility="visibility"
              :module-id="moduleId"
              :nested-list-mode="nestedListMode"
            />
          </template>
          <span data-sop-list-close>{{ listDelimiter(node, 'close') }}</span>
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
            <span v-for="(item, itemIndex) in visibleItems(node)" :key="itemIndex" class="block">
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
