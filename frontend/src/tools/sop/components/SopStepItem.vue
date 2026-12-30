<script setup lang="ts">
import SopNodes from '@/tools/sop/components/SopNodes.vue'
import type { SopVisibilityContext } from '@/tools/sop/lib/sopContent'
import type { SopStep } from '@/tools/sop/types'

defineOptions({ name: 'SopStepItem' })

defineProps<{
  step: SopStep
  visibility: SopVisibilityContext
  moduleId: string | null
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
        class="pl-4 text-sm text-foreground/90 [text-indent:-1rem]"
      >
        <SopNodes :nodes="line" :visibility="visibility" :module-id="moduleId" />
      </p>
    </div>
  </div>
</template>
