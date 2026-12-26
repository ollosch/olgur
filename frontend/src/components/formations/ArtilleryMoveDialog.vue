<script setup lang="ts">
import { X } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import type { FormationArtilleryDestination } from '@/types/formation'

const props = defineProps<{
  open: boolean
  sourceName: string
  destinations: FormationArtilleryDestination[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [formationId: string]
}>()

useModalShortcutGuard(() => props.open)

function choose(destination: FormationArtilleryDestination): void {
  emit('select', destination.formationId)
  emit('update:open', false)
}
</script>

<template>
  <Dialog v-if="props.open" :open="true" @update:open="emit('update:open', $event)">
    <DialogContent
      data-test="artillery-move-dialog"
      :show-close-button="false"
      class="flex max-h-[85vh] w-full max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
    >
      <div class="flex shrink-0 items-start gap-2 border-b border-border/70 px-3 py-2">
        <div class="min-w-0 flex-1">
          <DialogTitle class="text-xs font-bold uppercase tracking-wide text-foreground">
            Move assigned artillery point
          </DialogTitle>
          <DialogDescription class="text-[10px] text-muted-foreground">
            Move one assigned artillery point from {{ props.sourceName }} to another in-play
            formation on this side.
          </DialogDescription>
        </div>
        <button
          type="button"
          data-test="artillery-move-close"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors active:bg-muted"
          aria-label="Close artillery move picker"
          @click="emit('update:open', false)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <div class="grid gap-1">
          <button
            v-for="destination in props.destinations"
            :key="destination.formationId"
            type="button"
            data-test="artillery-move-option"
            :data-formation-id="destination.formationId"
            class="flex min-h-9 items-center justify-between gap-2 rounded border border-border bg-secondary px-2 py-1.5 text-left text-[11px] font-medium text-foreground transition-colors active:bg-muted"
            :aria-label="`Move one assigned artillery point to ${destination.name}`"
            :title="`Move one assigned artillery point to ${destination.name}`"
            @click="choose(destination)"
          >
            <span class="min-w-0 truncate">{{ destination.name }}</span>
            <span class="flex shrink-0 flex-col items-end text-[10px] tabular-nums text-muted-foreground">
              <span data-test="artillery-move-destination-assigned">
                Assigned {{ destination.assignedArtilleryPoints }}
              </span>
              <span data-test="artillery-move-destination-intrinsic">
                Intrinsic {{ destination.intrinsicArtillery }}
              </span>
            </span>
          </button>
        </div>
        <p
          v-if="props.destinations.length === 0"
          data-test="artillery-move-empty"
          class="mt-2 text-center text-[10px] text-muted-foreground"
        >
          No other formations are in play on this side.
        </p>
      </div>
    </DialogContent>
  </Dialog>
</template>
