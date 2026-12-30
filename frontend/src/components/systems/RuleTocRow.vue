<script setup lang="ts">
import type { Rule } from '@/types/domain'
import RuleContent from '@/components/RuleContent.vue'

/**
 * One table-of-contents row: Rule number and rendered title.
 */
interface Props {
  rule: Rule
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
    <span class="text-foreground/90 text-sm group-hover:text-foreground transition-colors">
      <RuleContent :content="rule.title" :module-id="rule.module_id" />
    </span>
  </button>
</template>
