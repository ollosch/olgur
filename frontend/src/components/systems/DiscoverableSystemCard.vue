<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { DiscoverableSystem } from '@/types/domain'
import { Badge } from '@/components/ui/badge'

interface Props {
  system: DiscoverableSystem
}

const props = defineProps<Props>()
const router = useRouter()

const releasedModules = computed(() => props.system.release_summary.released_modules)
const releasedCount = computed(() => props.system.release_summary.released_module_count)

function openPresentation(): void {
  void router.push({
    name: 'system-presentation',
    params: { systemId: props.system.id },
  })
}
</script>

<template>
  <div
    data-test="discoverable-system-card"
    class="bg-card border border-border rounded-lg overflow-hidden flex gap-4 p-4 cursor-pointer hover:bg-muted/30 transition-colors"
    role="button"
    tabindex="0"
    @click="openPresentation()"
    @keydown.enter.prevent="openPresentation()"
    @keydown.space.prevent="openPresentation()"
  >
    <img
      v-if="system.cover_image"
      :src="system.cover_image"
      :alt="system.name"
      class="w-20 h-20 object-cover rounded shrink-0"
    />
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="text-foreground font-medium">{{ system.name }}</span>
        <Badge variant="secondary" class="text-xs">
          {{ releasedCount }} {{ releasedCount === 1 ? 'module' : 'modules' }} released
        </Badge>
      </div>
      <div class="text-xs text-muted-foreground mt-0.5">{{ system.slug }}</div>
      <p v-if="system.description" class="text-sm text-muted-foreground mt-2">
        {{ system.description }}
      </p>
      <div v-if="releasedModules.length > 0" class="text-xs text-muted-foreground mt-1">
        Released: {{ releasedModules.map((module) => module.name).join(', ') }}
      </div>
    </div>
  </div>
</template>
