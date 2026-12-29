<script setup lang="ts">
import { computed, ref } from 'vue'
import { isRuleComparisonIdentical, useContentStore } from '@/stores/content'
import type { RuleComparison } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import type { Rule } from '@/types/domain'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import RuleContent from '@/components/RuleContent.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { useContentEditDialog } from '@/composables/useContentEditDialog'
import type { ContentEditSubmitResult } from '@/composables/useContentEditDialog'
import { useParentSelection } from '@/composables/useParentSelection'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import ContentDialogFeedback from './ContentDialogFeedback.vue'
import ParentPicker from './ParentPicker.vue'
import RuleSearchInput from './RuleSearchInput.vue'

interface Props {
  open: boolean
  rule: Rule
}

type FormValues = {
  number: string
  title: string
  content: string
  parent_id: string | null
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const systemStore = useSystemStore()
const contentStore = useContentStore()

// ---------------------------------------------------------------------------
// Released-version propagation
//
// In Draft mode the dialog edits the Draft Rule. When the latest Released
// snapshot still has identical content, offer to apply the same content
// correction to the release as well.
// ---------------------------------------------------------------------------

const manifestEntry = computed(() => contentStore.manifestByModule[props.rule.module_id])
const versionId = computed(() => manifestEntry.value?.version_id ?? '')

const canPropagateToRelease = computed((): boolean =>
  contentStore.canPropagateToRelease(props.rule.module_id),
)

const comparison = ref<RuleComparison | null>(null)
const comparisonLoading = ref(false)
const propagateToRelease = ref(false)
let comparisonController: AbortController | null = null

const offerReleasePropagation = computed(
  (): boolean =>
    canPropagateToRelease.value &&
    !comparisonLoading.value &&
    isRuleComparisonIdentical(comparison.value),
)

function cancelComparison(): void {
  comparisonController?.abort()
  comparisonController = null
  comparisonLoading.value = false
}

async function loadComparison(): Promise<void> {
  cancelComparison()
  comparison.value = null
  propagateToRelease.value = false
  if (!canPropagateToRelease.value) return

  const controller = new AbortController()
  comparisonController = controller
  comparisonLoading.value = true

  try {
    const result = await contentStore.fetchRuleComparison(
      systemStore.currentSystem?.id ?? '',
      props.rule.module_id,
      props.rule.id,
      { signal: controller.signal },
    )
    if (!controller.signal.aborted) comparison.value = result
  } catch {
    if (!controller.signal.aborted) comparison.value = null
  } finally {
    if (!controller.signal.aborted) comparisonLoading.value = false
  }
}

// ---------------------------------------------------------------------------
// Shared edit-dialog lifecycle
// ---------------------------------------------------------------------------

async function submitValues(values: FormValues): Promise<ContentEditSubmitResult> {
  const result = await contentStore.updateRule(
    systemStore.currentSystem?.id ?? '',
    props.rule.module_id,
    props.rule.id,
    {
      number: values.number,
      title: values.title,
      content: values.content,
      parent_id: values.parent_id ?? null,
      sort_order: props.rule.sort_order,
    },
  )

  if (!result.ok) return result

  if (
    propagateToRelease.value &&
    offerReleasePropagation.value &&
    comparison.value &&
    versionId.value !== ''
  ) {
    const amendment = await contentStore.amendReleasedRule(
      systemStore.currentSystem?.id ?? '',
      props.rule.module_id,
      versionId.value,
      comparison.value.released.snapshotId,
      comparison.value.expectedRevision,
      values.content,
    )

    if (!amendment.ok) {
      return {
        ok: false,
        errors: {
          content:
            amendment.errors['content'] ??
            amendment.errors['form'] ??
            amendment.errors['base'] ??
            'Failed to update the released version.',
        },
      }
    }
  }

  return { ok: true }
}

const {
  defineField,
  errors,
  setFieldValue,
  confirmOpen,
  submitDisabled,
  readOnly,
  formErrors,
  onSubmit,
  onOpenChange,
  onCancel,
  onConfirmDiscard,
} = useContentEditDialog<FormValues>({
  open: () => props.open,
  emitOpen: (open) => emit('update:open', open),
  readOnly: () => contentStore.readOnly,
  initialValues: () => ({
    number: props.rule.number,
    title: props.rule.title,
    content: props.rule.content.replaceAll('<br>', '\n'),
    parent_id: props.rule.parent_id,
  }),
  submit: submitValues,
  onOpen: () => {
    void loadComparison()
  },
  onClose: cancelComparison,
})

const [ruleNumber, ruleNumberAttrs] = defineField('number')
const [title, titleAttrs] = defineField('title')
const [content, contentAttrs] = defineField('content')
const [parentId] = defineField('parent_id')

// ---------------------------------------------------------------------------
// Parent selection
// ---------------------------------------------------------------------------

const { excludedIds, selectedParent, selectParent, clearParent } = useParentSelection<Rule>({
  entityId: () => props.rule.id,
  parentId: () => parentId.value ?? null,
  childrenOf: (id) => contentStore.childrenMap.get(id) ?? [],
  entityById: (id) => contentStore.rulesById.get(id),
  setParentId: (id) => {
    void setFieldValue('parent_id', id)
  },
})
</script>

<template>
  <Dialog :open="props.open" @update:open="onOpenChange">
    <DialogContent class="overflow-y-auto max-h-[98dvh] sm:max-h-[95dvh]">
      <DialogHeader>
        <DialogTitle>Edit Rule</DialogTitle>
        <DialogDescription class="sr-only"
          >Edit the rule number, title, content and parent</DialogDescription
        >
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="onSubmit">
        <FieldGroup>
          <Field>
            <FieldLabel for="rule-number">Number</FieldLabel>
            <Input
              id="rule-number"
              v-model="ruleNumber"
              v-bind="ruleNumberAttrs"
              placeholder="A.1.2"
            />
            <div v-if="errors.number" class="text-destructive text-sm">{{ errors.number }}</div>
          </Field>

          <Field>
            <FieldLabel for="rule-title">Title</FieldLabel>
            <Input id="rule-title" v-model="title" v-bind="titleAttrs" placeholder="Rule title" />
            <div v-if="errors.title" class="text-destructive text-sm">{{ errors.title }}</div>
            <p class="text-muted-foreground text-xs">Markdown is supported.</p>
          </Field>

          <ParentPicker
            :selected="selectedParent"
            :error="errors.parent_id"
            hint="Note: changing the parent does not automatically update the rule number."
            @clear="clearParent"
          >
            <template #selected="{ parent }">
              <span class="font-mono text-primary">{{ parent.number }}</span>
              <RuleContent
                class="text-foreground/80 min-w-0 truncate"
                :content="parent.title"
                :module-id="parent.module_id"
              />
            </template>

            <template #search>
              <RuleSearchInput
                :module-id="props.rule.module_id"
                :excluded-ids="excludedIds"
                @select="selectParent"
              />
            </template>
          </ParentPicker>

          <Field>
            <FieldLabel for="rule-content">Content (Markdown)</FieldLabel>
            <Textarea
              id="rule-content"
              v-model="content"
              v-bind="contentAttrs"
              rows="6"
              placeholder="Rule content…"
              class="min-h-[80px]"
            />
            <div v-if="errors.content" class="text-destructive text-sm">{{ errors.content }}</div>
          </Field>
        </FieldGroup>

        <label
          v-if="offerReleasePropagation"
          class="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground"
        >
          <Checkbox
            :model-value="propagateToRelease"
            @update:model-value="propagateToRelease = $event as boolean"
          />
          <span>
            Also apply this correction to the released version
            <span class="block text-muted-foreground text-xs">
              The released and draft content are identical.
            </span>
          </span>
        </label>

        <ContentDialogFeedback :read-only="readOnly" :form-errors="formErrors" />

        <DialogFooter>
          <Button variant="ghost" type="button" @click="onCancel"> Cancel </Button>
          <Button type="submit" :disabled="submitDisabled">Save</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  <DiscardChangesDialog v-model:open="confirmOpen" @confirm="onConfirmDiscard" />
</template>
