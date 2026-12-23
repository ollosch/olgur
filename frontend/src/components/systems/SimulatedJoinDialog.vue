<script setup lang="ts">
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

const props = defineProps<{
  open: boolean
  joining: boolean
  systemName: string
  dialogTest: string
  confirmTest: string
}>()

const emit = defineEmits<{
  'update:open': [open: boolean]
  confirm: []
}>()

useModalShortcutGuard(() => props.open)
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent :data-test="dialogTest">
      <DialogHeader>
        <DialogTitle>Simulated payment</DialogTitle>
        <DialogDescription>
          This is a simulated payment. No money will be charged, but joining grants real access to
          {{ systemName }}.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" :disabled="joining" @click="emit('update:open', false)">
          Cancel
        </Button>
        <Button :data-test="confirmTest" :disabled="joining" @click="emit('confirm')">
          Confirm payment
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
