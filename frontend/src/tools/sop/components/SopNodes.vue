<script setup lang="ts">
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
} from '@/tools/sop/lib/sopContent'
import type { SopNode } from '@/tools/sop/types'

defineOptions({ name: 'SopNodes' })

defineProps<{
  nodes: SopNode[]
  visibility: SopVisibilityContext
  moduleId: string | null
}>()
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <template v-if="isNodeDisplayed(node, visibility)">
      <RuleContent v-if="isTextNode(node)" :content="node.content" :module-id="moduleId" />

      <span v-else-if="isGroupNode(node)" data-sop-group>
        <SopNodes :nodes="node.nodes" :visibility="visibility" :module-id="moduleId" />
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

      <span v-else-if="isListNode(node)" data-sop-nested-list="inline">
        <template v-for="(item, itemIndex) in visibleListItems(node, visibility)" :key="itemIndex">
          <span v-if="itemIndex === 0" data-sop-list-open>{{
            SOP_LIST_DELIMITERS[node.delimiter].open
          }}</span>
          <span v-else data-sop-list-separator>{{ SOP_LIST_SEPARATOR }}</span>
          <SopNodes :nodes="item" :visibility="visibility" :module-id="moduleId" />
        </template>
        <span data-sop-list-close>{{ SOP_LIST_DELIMITERS[node.delimiter].close }}</span>
      </span>
    </template>
  </template>
</template>
