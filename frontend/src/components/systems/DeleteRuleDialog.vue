<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import type { ResponseErrors } from '@/lib/http'
import type { Rule, RuleDeletionMode } from '@/types/domain'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDialogMechanics } from '@/composables/useDialogMechanics'
import ContentDialogFeedback from './ContentDialogFeedback.vue'

interface Props {
  open: boolean
  rule: Rule
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const systemStore = useSystemStore()
const contentStore = useContentStore()

const { submitting, onOpenChange, onCancel, runSubmit } = useDialogMechanics({
  open: () => props.open,
  emitOpen: (open) => emit('update:open', open),
})

const readOnly = computed((): boolean => contentStore.readOnly)
const mode = ref<RuleDeletionMode>('re_parent')
const errors = ref<string[]>([])

const childCount = computed(() => contentStore.childrenMap.get(props.rule.id)?.length ?? 0)
const hasChildren = computed(() => childCount.value > 0)

watch(
  () => props.open,
  (open) => {
    if (open) {
      mode.value = 're_parent'
      errors.value = []
    }
  },
)

function collectErrorMessages(sourceErrors: ResponseErrors): string[] {
  const messages: string[] = []
  for (const key of ['form', 'base', ...Object.keys(sourceErrors)]) {
    const message = sourceErrors[key]
    if (message && !messages.includes(message)) messages.push(message)
  }
  return messages
}

async function confirm(): Promise<void> {
  if (readOnly.value) return

  await runSubmit(async () => {
    errors.value = []
    const result = await contentStore.deleteRule(
      systemStore.currentSystem?.id ?? '',
      props.rule.module_id,
      props.rule.id,
      mode.value,
    )

    if (!result.ok) {
      const messages = collectErrorMessages(result.errors)
      errors.value = messages.length > 0 ? messages : ['Could not delete the rule.']
      return false
    }

    emit('deleted')
    return true
  })
}
</script>

<template>
  <Dialog :open="props.open" @update:open="onOpenChange">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Delete Rule</DialogTitle>
        <DialogDescription>
          Delete rule <span class="font-mono">{{ rule.number }}</span
          >.
        </DialogDescription>
      </DialogHeader>

      <div v-if="hasChildren" class="space-y-3">
        <p class="text-sm text-muted-foreground">
          This rule has {{ childCount }} direct child rule{{ childCount === 1 ? '' : 's' }}. Choose
          how to handle them:
        </p>
        <RadioGroup v-model="mode" class="space-y-3">
          <div class="flex items-start gap-2 text-sm">
            <RadioGroupItem id="delete-mode-re-parent" value="re_parent" class="mt-0.5" />
            <Label for="delete-mode-re-parent" class="cursor-pointer">
              <span class="font-medium">Re-parent</span>
              <span class="block text-muted-foreground text-xs">
                Move children up to this rule's parent.
              </span>
            </Label>
          </div>
          <div class="flex items-start gap-2 text-sm">
            <RadioGroupItem id="delete-mode-recursive" value="recursive" class="mt-0.5" />
            <Label for="delete-mode-recursive" class="cursor-pointer">
              <span class="font-medium">Recursive</span>
              <span class="block text-muted-foreground text-xs">
                Delete this rule and all of its descendants.
              </span>
            </Label>
          </div>
        </RadioGroup>
      </div>
      <p v-else class="text-sm text-muted-foreground">
        This rule has no children. This action cannot be undone.
      </p>

      <ContentDialogFeedback :read-only="readOnly" :form-errors="errors" />

      <DialogFooter>
        <Button variant="ghost" @click="onCancel">Cancel</Button>
        <Button variant="destructive" :disabled="submitting || readOnly" @click="confirm"
          >Delete</Button
        >
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
