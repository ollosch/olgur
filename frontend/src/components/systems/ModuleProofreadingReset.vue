<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { useProofreadStore } from '@/stores/proofread'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
  systemId: string
  moduleId: string
  moduleName: string
}>()

const proofreadStore = useProofreadStore()
const dialogOpen = ref(false)
const submitting = ref(false)

useModalShortcutGuard(dialogOpen)

function open(): void {
  dialogOpen.value = true
}

function cancel(): void {
  if (submitting.value) return
  dialogOpen.value = false
}

async function confirm(): Promise<void> {
  if (submitting.value) return
  submitting.value = true
  try {
    const result = await proofreadStore.resetModule(props.systemId, props.moduleId)
    if (!result.ok) {
      toast.error('Could not reset proofreading.')
      return
    }
    dialogOpen.value = false
    toast.success(`Proofreading reset for ${props.moduleName}.`)
  } catch {
    toast.error('Could not reset proofreading.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Card data-test="module-proofreading-reset">
    <CardHeader>
      <CardTitle>Proofreading</CardTitle>
      <CardDescription>Clear all proofread marks for this module's content.</CardDescription>
    </CardHeader>
    <CardContent>
      <Button type="button" variant="destructive" data-test="reset-proofreading" @click="open">
        Reset proofreading
      </Button>
    </CardContent>
  </Card>

  <Dialog
    v-if="dialogOpen"
    :open="dialogOpen"
    @update:open="
      (value) => {
        if (!value) cancel()
      }
    "
  >
    <DialogContent data-test="reset-proofreading-dialog" class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Reset proofreading?</DialogTitle>
        <DialogDescription>
          This clears all review marks for {{ moduleName }} and leaves other modules untouched.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          data-test="reset-proofreading-cancel"
          :disabled="submitting"
          @click="cancel"
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          data-test="reset-proofreading-confirm"
          :disabled="submitting"
          @click="confirm"
        >
          Reset proofreading
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
