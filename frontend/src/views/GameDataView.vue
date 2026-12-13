<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'
import { provideRuleRenderContext } from '@/composables/useRuleContentRenderer'
import SopViewer from '@/components/game-data/SopViewer.vue'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import type { SopContent } from '@/types/domain'

const route = useRoute()
const contentStore = useContentStore()
const { offline } = useOnline()

const gameDatumId = computed(() => route.params['gameDatumId'] as string)

const gameDatum = computed(
  () =>
    contentStore.allGameData.find((d) => d.id === gameDatumId.value && d.type === 'sop') ?? null,
)

provideRuleRenderContext(() => gameDatum.value?.module_id)

const canProofread = computed(
  (): boolean =>
    !offline.value &&
    contentStore.viewMode === 'draft' &&
    gameDatum.value !== null &&
    (contentStore.permissionsFor(gameDatum.value.module_id)?.['content.proofread'] ?? false),
)

const content = computed((): SopContent | null => {
  if (!gameDatum.value) return null
  return gameDatum.value.content as unknown as SopContent
})
</script>

<template>
  <div class="overflow-auto p-6 h-full">
    <!-- Not found -->
    <div v-if="!gameDatum" class="text-sm text-muted-foreground">Game data not found.</div>

    <template v-else>
      <div class="flex items-center gap-2 mb-1">
        <h1 class="text-lg font-semibold text-foreground">
          {{ gameDatum.name }}
        </h1>
        <ProofreadToggle v-if="canProofread" entity-type="game_datum" :entity-id="gameDatum.id" />
      </div>
      <p class="text-xs text-muted-foreground mb-6 capitalize">
        {{ gameDatum.type }}
      </p>

      <div v-if="content" :data-rule-context="gameDatum.module_id">
        <SopViewer :sop-id="gameDatum.id" :content="content" />
      </div>
    </template>
  </div>
</template>
