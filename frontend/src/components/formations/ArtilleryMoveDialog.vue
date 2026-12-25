<script setup lang="ts">
import { X } from '@lucide/vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import {
  FORMATION_ARTILLERY_MAX,
  type FormationArtilleryDestination,
} from '@/types/formation'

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
  if (destination.artilleryPoints >= FORMATION_ARTILLERY_MAX) return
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
            Move artillery point
          </DialogTitle>
          <DialogDescription class="text-[10px] text-muted-foreground">
            Move one artillery point from {{ props.sourceName }} to another in-play formation on
            this side.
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
            class="flex min-h-9 items-center justify-between gap-2 rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            :class="
              destination.artilleryPoints >= FORMATION_ARTILLERY_MAX
                ? 'border-border bg-secondary text-muted-foreground'
                : 'border-border bg-secondary text-foreground active:bg-muted'
            "
            :disabled="destination.artilleryPoints >= FORMATION_ARTILLERY_MAX"
            :aria-label="`Move one artillery point to ${destination.name}`"
            :title="
              destination.artilleryPoints >= FORMATION_ARTILLERY_MAX
                ? `${destination.name} is at the artillery cap`
                : `Move one artillery point to ${destination.name}`
            "
            @click="choose(destination)"
          >
            <span class="min-w-0 truncate">{{ destination.name }}</span>
            <span class="shrink-0 text-[10px] tabular-nums text-muted-foreground">
              {{ destination.artilleryPoints }} / {{ FORMATION_ARTILLERY_MAX }}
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
