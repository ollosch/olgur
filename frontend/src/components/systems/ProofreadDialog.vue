<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useProofreadStore, type NeedsProofreadingEntry } from '@/stores/proofread'
import ProofreadToggle from '@/components/systems/ProofreadToggle.vue'
import RuleContent from '@/components/RuleContent.vue'

interface Props {
  open: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const router = useRouter()
const route = useRoute()
const panelStore = useLeftPanelStore()
const shortcutStore = useShortcutStore()
const proofreadStore = useProofreadStore()

useModalShortcutGuard(() => props.open)

function close(): void {
  emit('update:open', false)
}

function navigate(entry: NeedsProofreadingEntry): void {
  const systemId = route.params['systemId'] as string

  if (entry.type === 'rule') {
    router.push({ name: 'system-rule', params: { systemId, ruleId: entry.id } })
  } else {
    shortcutStore.openSearch('index')
  }

  panelStore.closeOverlay()
  close()
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Proofread</DialogTitle>
        <DialogDescription>Content that still needs proofreading.</DialogDescription>
      </DialogHeader>

      <div
        v-if="proofreadStore.needsProofreading.length === 0"
        class="text-sm text-muted-foreground"
      >
        Nothing needs proofreading.
      </div>

      <div v-else class="space-y-1 max-h-[60vh] overflow-y-auto">
        <div
          v-for="entry in proofreadStore.needsProofreading"
          :key="`${entry.type}:${entry.id}`"
          class="flex items-center gap-1 pr-2 group"
        >
          <button
            class="flex items-baseline gap-2 flex-1 min-w-0 text-left"
            @click="navigate(entry)"
          >
            <span
              v-if="entry.sublabel"
              class="font-mono text-xs text-primary font-semibold shrink-0 w-12 text-right"
            >
              {{ entry.sublabel }}
            </span>
            <RuleContent
              class="text-xs text-foreground/80 truncate"
              :content="entry.label"
              :module-id="entry.moduleId"
            />
          </button>
          <ProofreadToggle
            :entity-type="entry.type"
            :entity-id="entry.id"
            action-label="Mark done"
          />
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" @click="close">Close</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
