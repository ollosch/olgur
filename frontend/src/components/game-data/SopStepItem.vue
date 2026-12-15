<script setup lang="ts">
import SopNodes from '@/components/game-data/SopNodes.vue'
import type { SopVisibilityContext } from '@/lib/sopContent'
import type { SopNestedListMode, SopStep } from '@/types/sop'

defineOptions({ name: 'SopStepItem' })

defineProps<{
  step: SopStep
  visibility: SopVisibilityContext
  moduleId: string | null
  nestedListMode: SopNestedListMode
}>()
</script>

<template>
  <div class="space-y-1.5" data-sop-step>
    <div v-if="step.number || step.actor" class="flex items-start gap-2 text-sm">
      <span
        v-if="step.number"
        data-sop-step-number
        class="shrink-0 font-mono text-xs text-muted-foreground"
      >
        {{ step.number }}
      </span>
      <span
        v-if="step.actor"
        :data-sop-actor="step.actor"
        class="shrink-0 rounded border border-border bg-muted px-1 text-[10px] font-semibold leading-none text-muted-foreground"
      >
        {{ step.actor }}
      </span>
    </div>

    <div class="space-y-1">
      <p
        v-for="(line, lineIndex) in step.lines"
        :key="lineIndex"
        class="text-sm text-foreground/90"
      >
        <SopNodes
          :nodes="line"
          :visibility="visibility"
          :module-id="moduleId"
          :nested-list-mode="nestedListMode"
        />
      </p>
    </div>
  </div>
</template>
