<script setup lang="ts">
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import type { Rule } from '@/types/domain'

import { Button } from '@/components/ui/button'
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
  moduleId: string
  /** The parent selected when the dialog opens; `null` creates a root Rule. */
  defaultParentId: string | null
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
  created: [rule: Rule]
}>()

const systemStore = useSystemStore()
const contentStore = useContentStore()

function nextSiblingSortOrder(parentId: string | null): number {
  const siblings = (contentStore.childrenMap.get(parentId) ?? []).filter(
    (rule) => rule.module_id === props.moduleId,
  )
  if (siblings.length === 0) return 0
  return Math.max(...siblings.map((rule) => rule.sort_order)) + 1
}

async function submitValues(values: FormValues): Promise<ContentEditSubmitResult> {
  const parentId = values.parent_id ?? null
  const result = await contentStore.createRule(
    systemStore.currentSystem?.id ?? '',
    props.moduleId,
    {
      number: values.number,
      title: values.title,
      content: values.content,
      parent_id: parentId,
      sort_order: nextSiblingSortOrder(parentId),
    },
  )

  if (!result.ok) return result

  emit('created', result.data)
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
    number: '',
    title: '',
    content: '',
    parent_id: props.defaultParentId,
  }),
  submit: submitValues,
})

const [ruleNumber, ruleNumberAttrs] = defineField('number')
const [title, titleAttrs] = defineField('title')
const [content, contentAttrs] = defineField('content')
const [parentId] = defineField('parent_id')

const { excludedIds, selectedParent, selectParent, clearParent } = useParentSelection<Rule>({
  entityId: () => null,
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
        <DialogTitle>Create Rule</DialogTitle>
        <DialogDescription class="sr-only"
          >Create a rule number, title, content and parent</DialogDescription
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
                :module-id="props.moduleId"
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

        <ContentDialogFeedback :read-only="readOnly" :form-errors="formErrors" />

        <DialogFooter>
          <Button variant="ghost" type="button" @click="onCancel"> Cancel </Button>
          <Button type="submit" :disabled="submitDisabled">Create</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  <DiscardChangesDialog v-model:open="confirmOpen" @confirm="onConfirmDiscard" />
</template>
