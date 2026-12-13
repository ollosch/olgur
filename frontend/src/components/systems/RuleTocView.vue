<script setup lang="ts">
import { computed } from 'vue'
import type { Rule } from '@/types/domain'
import RuleTocRow from '@/components/systems/RuleTocRow.vue'

interface Props {
  rule: Rule
  childrenMap: Map<string | null, Rule[]>
}

const props = defineProps<Props>()
const emit = defineEmits<{ select: [rule: Rule] }>()

const children = computed(() => props.childrenMap.get(props.rule.id) ?? [])
</script>

<template>
  <div>
    <div v-if="children.length > 0">
      <RuleTocRow
        v-for="child in children"
        :key="child.id"
        :rule="child"
        @select="emit('select', $event)"
      />
    </div>
  </div>
</template>
