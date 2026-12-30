<script setup lang="ts">
import ToolSurface from '@/tools/shell/ToolSurface.vue'
import ToolSurfaceHeader from '@/tools/shell/ToolSurfaceHeader.vue'
import TankCalculator from '@/tools/tank/components/TankCalculator.vue'
import TankReferenceControls from '@/tools/tank/components/TankReferenceControls.vue'
import TankReferenceTab from '@/tools/tank/components/TankReferenceTab.vue'
import { useTankToolStore } from '@/tools/tank/store/tankTool'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const store = useTankToolStore()
</script>

<template>
  <ToolSurface
    tool="tank"
    :open="props.open"
    title="Tank Tool"
    @close="emit('close')"
    v-slot="{ chrome }"
  >
    <div
      data-test="tank-surface"
      class="@container/tank-tool flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <ToolSurfaceHeader :chrome="chrome">
        <TankReferenceControls v-if="store.activeView === 'reference'" />
        <button
          type="button"
          data-test="tank-calculator-toggle"
          :aria-pressed="store.activeView === 'calculator' ? 'true' : 'false'"
          title="Show or hide the Calculator"
          class="ml-auto inline-flex h-8 shrink-0 items-center justify-center rounded border px-2.5 text-xs font-semibold transition-colors"
          :class="
            store.activeView === 'calculator'
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="store.toggleCalculator()"
        >
          Calculator
        </button>
      </ToolSurfaceHeader>

      <div
        data-test="tank-view-panel"
        :data-view="store.activeView"
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <TankReferenceTab v-if="store.activeView === 'reference'" />
        <TankCalculator v-else />
      </div>
    </div>
  </ToolSurface>
</template>
