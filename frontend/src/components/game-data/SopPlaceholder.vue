<script setup lang="ts">
import { computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { X } from '@lucide/vue'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { useSopPlaceholderStore } from '@/stores/sopPlaceholder'

// Strictly wider than 1500px, including fractional viewport widths such as
// 1500.5px. The CSS range comparison excludes the 1500px boundary itself.
const SOP_PANEL_QUERY = '(width > 1500px)'

const store = useSopPlaceholderStore()
const isWideViewport = useMediaQuery(SOP_PANEL_QUERY)

// Only the full-screen surface is modal. The docked panel leaves global
// shortcuts available, matching the reader's behaviour.
useModalShortcutGuard(() => store.isOpen && !isWideViewport.value)

const surface = computed(() => (isWideViewport.value ? 'panel' : 'modal'))

function onModalOpenChange(open: boolean): void {
  if (!open) store.closePlaceholder()
}
</script>

<template>
  <aside
    v-if="store.isOpen && surface === 'panel'"
    data-test="sop-placeholder-panel"
    aria-label="Sequence of Play"
    class="flex h-full w-96 max-w-[45vw] shrink-0 flex-col border-l border-border bg-background"
  >
    <div class="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
      <span class="text-sm font-semibold text-foreground">Sequence of Play</span>
      <button
        data-test="sop-placeholder-close"
        class="flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-muted/50"
        title="Close"
        @click="store.closePlaceholder()"
      >
        <X class="h-4 w-4 text-muted-foreground" />
      </button>
    </div>

    <div
      data-test="sop-placeholder-body"
      class="flex flex-1 items-center justify-center p-6 text-center"
    >
      <p class="text-sm text-muted-foreground">The Sequence of Play viewer will appear here.</p>
    </div>
  </aside>

  <Dialog
    v-else-if="store.isOpen"
    :open="true"
    :unmount-on-hide="false"
    @update:open="onModalOpenChange"
  >
    <DialogContent
      data-test="sop-placeholder-modal"
      :show-close-button="false"
      class="top-0 left-0 flex h-full w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 shadow-none sm:max-w-none"
    >
      <DialogTitle class="sr-only">Sequence of Play</DialogTitle>
      <DialogDescription class="sr-only">Sequence of Play placeholder</DialogDescription>

      <div class="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <span class="text-sm font-semibold text-foreground">Sequence of Play</span>
        <button
          data-test="sop-placeholder-close"
          class="flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-muted/50"
          title="Close"
          @click="store.closePlaceholder()"
        >
          <X class="h-4 w-4 text-muted-foreground" />
        </button>
      </div>

      <div
        data-test="sop-placeholder-body"
        class="flex flex-1 items-center justify-center p-6 text-center"
      >
        <p class="text-sm text-muted-foreground">The Sequence of Play viewer will appear here.</p>
      </div>
    </DialogContent>
  </Dialog>
</template>
