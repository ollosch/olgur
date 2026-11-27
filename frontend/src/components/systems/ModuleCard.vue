<script setup lang="ts">
import type { Module } from '@/types/domain'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useVersionStatus } from '@/composables/useVersionStatus'
import { Settings } from '@lucide/vue'

const props = defineProps<{
  module: Module
  active: boolean
  canEdit: boolean
}>()

const emit = defineEmits<{
  select: [moduleId: string]
  edit: [moduleId: string]
}>()

const { hasReleasedVersion, displayVersion } = useVersionStatus(() => props.module.id)
</script>

<template>
  <div
    data-test="module-card"
    :data-module-id="module.id"
    :data-active="active ? 'true' : 'false'"
    :class="[
      'flex items-center gap-3 px-4 py-3 rounded-lg border bg-card transition-colors cursor-pointer hover:bg-muted/30',
      active ? 'border-primary ring-1 ring-primary/30' : 'border-border',
    ]"
    role="button"
    tabindex="0"
    @click="emit('select', props.module.id)"
    @keydown.enter.prevent="emit('select', props.module.id)"
    @keydown.space.prevent="emit('select', props.module.id)"
  >
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="text-foreground font-medium">{{ module.name }}</span>
        <Badge v-if="module.is_core" variant="secondary" class="text-xs">core</Badge>
        <Badge v-if="active" variant="secondary" class="text-xs">active</Badge>
      </div>
      <div v-if="module.description" class="text-xs text-muted-foreground mt-0.5 line-clamp-2">
        {{ module.description }}
      </div>
    </div>
    <Badge
      v-if="hasReleasedVersion"
      variant="secondary"
      class="text-xs shrink-0"
      data-test="module-release-badge"
    >
      {{ displayVersion }}
    </Badge>
    <Badge v-else variant="outline" class="text-xs shrink-0" data-test="module-release-badge">
      Not released
    </Badge>
    <Button
      v-if="canEdit"
      variant="ghost"
      size="icon"
      class="w-8 h-8 shrink-0"
      :title="`Edit ${module.name}`"
      :aria-label="`Edit ${module.name}`"
      data-test="module-edit-gear"
      @click.stop="emit('edit', props.module.id)"
    >
      <Settings class="w-4 h-4" />
    </Button>
  </div>
</template>
