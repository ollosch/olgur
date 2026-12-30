<script setup lang="ts">
import { Pin, PinOff, X } from '@lucide/vue'
import type { ToolSurfaceChrome } from './toolSurface'

const props = defineProps<{
  chrome: ToolSurfaceChrome | null
}>()
</script>

<template>
  <div
    :data-test="props.chrome ? `${props.chrome.tool}-panel-header` : undefined"
    class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-background"
    :class="props.chrome?.compact ? 'px-2 py-1.5' : 'px-3 py-2'"
  >
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
      <template v-if="props.chrome">
        <div v-if="$slots.title" class="flex min-w-0 shrink items-center gap-2">
          <slot name="title" />
        </div>
        <span
          v-else
          :data-test="`${props.chrome.tool}-panel-title`"
          :title="props.chrome.title"
          class="min-w-0 shrink truncate text-sm font-semibold text-foreground"
        >
          {{ props.chrome.title }}
        </span>
      </template>

      <div v-if="$slots.default" class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <slot />
      </div>
    </div>

    <div
      v-if="props.chrome"
      :data-test="`${props.chrome.tool}-panel-controls`"
      class="ml-auto flex shrink-0 items-center gap-1"
    >
      <button
        type="button"
        :data-test="`${props.chrome.tool}-panel-pin`"
        class="flex items-center justify-center rounded transition-colors hover:bg-muted/50"
        :class="props.chrome.compact ? 'h-6 w-6' : 'h-8 w-8'"
        :title="props.chrome.pinned ? 'Unpin panel' : 'Pin panel'"
        :aria-label="props.chrome.pinned ? 'Unpin panel' : 'Pin panel'"
        @click="props.chrome.togglePinned()"
      >
        <PinOff v-if="props.chrome.pinned" class="h-4 w-4 text-primary" />
        <Pin v-else class="h-4 w-4 text-muted-foreground" />
      </button>
      <button
        type="button"
        :data-test="`${props.chrome.tool}-panel-close`"
        class="flex items-center justify-center rounded transition-colors hover:bg-muted/50"
        :class="props.chrome.compact ? 'h-6 w-6' : 'h-8 w-8'"
        title="Close"
        aria-label="Close"
        @click="props.chrome.close()"
      >
        <X class="h-4 w-4 text-muted-foreground" />
      </button>
    </div>
  </div>
</template>
