<script setup lang="ts">
import { computed } from 'vue'
import ToolSurface from '@/components/game-data/ToolSurface.vue'
import TankReferenceTab from '@/components/tank/TankReferenceTab.vue'
import TankToHitTab from '@/components/tank/TankToHitTab.vue'
import { useTankToolStore, type TankToolTab } from '@/stores/tankTool'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const store = useTankToolStore()

const TABS: ReadonlyArray<{ id: TankToolTab; label: string }> = [
  { id: 'reference', label: 'Reference' },
  { id: 'kill-matrix', label: 'Kill Matrix' },
  { id: 'to-hit', label: 'To Hit' },
]

const activeTabLabel = computed(
  () => TABS.find((tab) => tab.id === store.activeTab)?.label ?? 'Reference',
)
</script>

<template>
  <ToolSurface tool="tank" :open="props.open" title="Tank Tool" @close="emit('close')">
    <div
      data-test="tank-surface"
      class="@container/tank-tool flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div
        role="tablist"
        aria-label="Tank Tool sections"
        data-test="tank-tabs"
        class="flex shrink-0 items-center gap-1 border-b border-border bg-background px-2 py-1.5"
      >
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="store.activeTab === tab.id"
          :data-test="`tank-tab-${tab.id}`"
          class="inline-flex h-8 items-center justify-center rounded px-3 text-xs font-semibold transition-colors"
          :class="
            store.activeTab === tab.id
              ? 'bg-muted text-primary'
              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
          "
          @click="store.setActiveTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>

      <div
        data-test="tank-tab-panel"
        :data-tab="store.activeTab"
        class="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <TankReferenceTab v-if="store.activeTab === 'reference'" />
        <TankToHitTab v-else-if="store.activeTab === 'to-hit'" />
        <div
          v-else
          data-test="tank-tab-placeholder"
          class="min-h-0 flex-1 overflow-y-auto p-4 text-sm text-muted-foreground"
        >
          <h2 class="mb-2 text-sm font-semibold text-foreground">{{ activeTabLabel }}</h2>
          <p>{{ activeTabLabel }} content coming soon.</p>
        </div>
      </div>
    </div>
  </ToolSurface>
</template>
