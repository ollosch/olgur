<script setup lang="ts">
import { ref } from 'vue'
import RuleContent from '@/components/RuleContent.vue'
import {
  isNestedListNode,
  isNodeDisplayed,
  isSpanNode,
  isTermNode,
  isTextNode,
  visibleNestedListLines,
  visibleTermRefs,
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

/** Build the labeled Rule-link token for one shared-term reference. */
function ruleToken(ref: string): string {
  return `{{L:${ref}#${ref}}}`
}

function visibleItems(node: SopNode): ReturnType<typeof visibleNestedListLines> {
  return isNestedListNode(node) ? visibleNestedListLines(node, props.visibility) : []
}
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <template v-if="isNodeDisplayed(node, visibility)">
      <RuleContent v-if="isTextNode(node)" :content="node.text" :module-id="moduleId" />

      <span v-else-if="isSpanNode(node)" data-sop-span>
        <SopNodes
          :nodes="node.nodes"
          :visibility="visibility"
          :module-id="moduleId"
          :nested-list-mode="nestedListMode"
        />
      </span>

      <span v-else-if="isTermNode(node)" data-sop-term-group>
        <span data-sop-term>{{ node.term }}</span>
        <template v-for="(ref, refIndex) in visibleTermRefs(node, visibility)" :key="ref.ref">
          <span v-if="refIndex > 0">, </span>
          <RuleContent :content="ruleToken(ref.ref)" :module-id="moduleId" />
        </template>
      </span>

      <template v-else-if="isNestedListNode(node)">
        <span v-if="nestedListMode === 'inline'" data-sop-nested-list="inline">
          <span v-if="node.prefix">{{ node.prefix }}</span>
          <template v-for="(item, itemIndex) in visibleItems(node)" :key="itemIndex">
            <span v-if="itemIndex > 0">{{ node.separator ?? ', ' }}</span>
            <SopNodes
              :nodes="item.nodes"
              :visibility="visibility"
              :module-id="moduleId"
              :nested-list-mode="nestedListMode"
            />
          </template>
          <span v-if="node.suffix">{{ node.suffix }}</span>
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
              v-for="(item, itemIndex) in visibleItems(node)"
              :key="itemIndex"
              class="block"
            >
              <SopNodes
                :nodes="item.nodes"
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
