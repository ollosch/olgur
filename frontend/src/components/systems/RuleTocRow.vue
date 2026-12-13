<script setup lang="ts">
import type { Rule } from '@/types/domain'
import RuleContent from '@/components/RuleContent.vue'
import VersionStatusBadge from '@/components/versions/VersionStatusBadge.vue'

/**
 * One table-of-contents row: Rule number, rendered title, and optionally the
 * release-status badge. The flat system TOC owns the badge and stretches the
 * title to fill the row; the grouped TOC and the in-rule child TOC do not.
 */
interface Props {
  rule: Rule
  showVersionBadge?: boolean
}

defineProps<Props>()
const emit = defineEmits<{ select: [rule: Rule] }>()
</script>

<template>
  <button
    class="w-full flex items-baseline gap-3 py-1 rounded-md hover:bg-muted/40 transition-colors text-left group"
    @click="emit('select', rule)"
  >
    <span class="font-mono text-sm text-primary font-semibold shrink-0 w-16 text-right">
      {{ rule.number }}
    </span>
    <span
      class="text-foreground/90 text-sm group-hover:text-foreground transition-colors"
      :class="{ 'flex-1 min-w-0': showVersionBadge }"
    >
      <RuleContent :content="rule.title" :module-id="rule.module_id" />
    </span>
    <VersionStatusBadge v-if="showVersionBadge" :module-id="rule.module_id" show-details />
  </button>
</template>
