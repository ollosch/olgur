<script setup lang="ts">
import { X } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'

const props = defineProps<{
  open: boolean
  sideName: string
  formationName: string
  currentFolder: string | null
  folders: string[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [folder: string | null]
}>()

useModalShortcutGuard(() => props.open)

function choose(folder: string | null): void {
  emit('select', folder)
  emit('update:open', false)
}

function optionLabel(folder: string | null): string {
  return folder === null ? 'Unfiled' : folder
}

function optionAriaLabel(folder: string | null): string {
  return `Move ${props.formationName} to ${optionLabel(folder)}`
}
</script>

<template>
  <Dialog v-if="props.open" :open="true" @update:open="emit('update:open', $event)">
    <DialogContent
      data-test="folder-assignment-dialog"
      :show-close-button="false"
      class="flex max-h-[85vh] w-full max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
    >
      <div class="flex shrink-0 items-start gap-2 border-b border-border/70 px-3 py-2">
        <div class="min-w-0 flex-1">
          <DialogTitle class="text-xs font-bold uppercase tracking-wide text-foreground">
            Move to folder
          </DialogTitle>
          <DialogDescription class="text-[10px] text-muted-foreground">
            Choose a folder on the {{ props.sideName }} side for {{ props.formationName }}.
          </DialogDescription>
        </div>
        <button
          type="button"
          data-test="folder-assignment-close"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
          aria-label="Close folder picker"
          title="Close"
          @click="emit('update:open', false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <div class="grid gap-1">
          <button
            type="button"
            data-test="folder-assignment-option"
            data-folder=""
            class="flex min-h-9 items-center justify-between rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors"
            :class="
              props.currentFolder === null
                ? 'border-primary/70 bg-primary/20 text-primary'
                : 'border-border bg-secondary text-foreground active:bg-muted'
            "
            :aria-pressed="props.currentFolder === null"
            :aria-label="optionAriaLabel(null)"
            :title="optionAriaLabel(null)"
            @click="choose(null)"
          >
            Unfiled
          </button>
          <button
            v-for="folder in props.folders"
            :key="folder"
            type="button"
            data-test="folder-assignment-option"
            :data-folder="folder"
            class="flex min-h-9 items-center justify-between rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors"
            :class="
              props.currentFolder === folder
                ? 'border-primary/70 bg-primary/20 text-primary'
                : 'border-border bg-secondary text-foreground active:bg-muted'
            "
            :aria-pressed="props.currentFolder === folder"
            :aria-label="optionAriaLabel(folder)"
            :title="optionAriaLabel(folder)"
            @click="choose(folder)"
          >
            {{ folder }}
          </button>
        </div>
        <p
          v-if="props.folders.length === 0"
          data-test="folder-assignment-empty"
          class="mt-2 text-center text-[10px] text-muted-foreground"
        >
          No folders yet. Create one from the side panel.
        </p>
      </div>
    </DialogContent>
  </Dialog>
</template>
