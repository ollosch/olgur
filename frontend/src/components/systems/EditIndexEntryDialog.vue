<script setup lang="ts">
import { computed } from 'vue'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'
import { formatRuleReference } from '@/lib/ruleReferences'
import type { IndexEntry, Rule } from '@/types/domain'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  TagsInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
} from '@/components/ui/tags-input'
import { useContentEditDialog } from '@/composables/useContentEditDialog'
import type { ContentEditSubmitResult } from '@/composables/useContentEditDialog'
import { useParentSelection } from '@/composables/useParentSelection'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'
import ContentDialogFeedback from './ContentDialogFeedback.vue'
import IndexEntrySearchInput from './IndexEntrySearchInput.vue'
import ParentPicker from './ParentPicker.vue'
import RuleSearchInput from './RuleSearchInput.vue'

interface Props {
  open: boolean
  entry: IndexEntry
}

type FormValues = {
  term: string
  definition: string
  notes: string
  parent_id: string | null
  rule_refs: string[]
  see_also: string[]
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const systemStore = useSystemStore()
const contentStore = useContentStore()

// ---------------------------------------------------------------------------
// Shared edit-dialog lifecycle
// ---------------------------------------------------------------------------

async function submitValues(values: FormValues): Promise<ContentEditSubmitResult> {
  const result = await contentStore.updateIndexEntry(
    systemStore.currentSystem?.id ?? '',
    props.entry.module_id,
    props.entry.id,
    {
      term: values.term,
      definition: values.definition,
      notes: values.notes,
      parent_id: values.parent_id ?? null,
      rule_refs: values.rule_refs,
      see_also: values.see_also,
    },
  )

  if (!result.ok) return result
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
    term: props.entry.term,
    definition: props.entry.definition,
    notes: props.entry.notes ?? '',
    parent_id: props.entry.parent_id,
    rule_refs: props.entry.relations?.rule_refs ?? [],
    see_also: props.entry.relations?.see_also ?? [],
  }),
  fieldAliases: {
    'relations.rule_refs': 'rule_refs',
    'relations.see_also': 'see_also',
  },
  submit: submitValues,
  onOpen: () => {
    const systemId = systemStore.currentSystem?.id
    if (systemId) {
      void contentStore.fetchMissingModules(systemId, systemStore.modules)
    }
  },
})

const [term, termAttrs] = defineField('term')
const [definition, definitionAttrs] = defineField('definition')
const [notes, notesAttrs] = defineField('notes')
const [parentId] = defineField('parent_id')
const [ruleRefs] = defineField('rule_refs')
const [seeAlso] = defineField('see_also')

// ---------------------------------------------------------------------------
// Parent selection
// ---------------------------------------------------------------------------

const {
  excludedIds: excludedParentIds,
  selectedParent,
  selectParent,
  clearParent,
} = useParentSelection<IndexEntry>({
  entityId: () => props.entry.id,
  parentId: () => parentId.value ?? null,
  childrenOf: (id) => contentStore.indexEntriesByParent.get(id) ?? [],
  entityById: (id) => contentStore.indexEntriesById.get(id),
  setParentId: (id) => {
    void setFieldValue('parent_id', id)
  },
})

// ---------------------------------------------------------------------------
// rule_refs multi-chip
// ---------------------------------------------------------------------------

/**
 * Stored rule refs use the shared reference contract (qualifiers including
 * `core:`, labels, case folding, and ranges), so resolve them to Rule ids
 * before excluding them from the picker. Broken refs exclude nothing.
 */
const excludedRuleIds = computed((): Set<string> => {
  const ids = new Set<string>()
  const context = { moduleId: props.entry.module_id }

  for (const ref of ruleRefs.value ?? []) {
    const rule = contentStore.resolveRuleReference(ref, context)
    if (rule) {
      ids.add(rule.id)
      continue
    }

    const range = contentStore.resolveRuleRange(ref, context)
    if (!range) continue
    const flattened = contentStore.flattenedRulesByModule.get(range.from.module_id) ?? []
    const fromIndex = flattened.findIndex((candidate) => candidate.id === range.from.id)
    const toIndex = flattened.findIndex((candidate) => candidate.id === range.to.id)
    if (fromIndex === -1 || toIndex < fromIndex) continue
    for (let index = fromIndex; index <= toIndex; index++) {
      ids.add(flattened[index]!.id)
    }
  }

  return ids
})

function addRuleRef(rule: Rule): void {
  const ref = formatRuleReference(rule, {
    globalRuleNumbers: contentStore.globalRuleNumbers,
    entryModuleId: props.entry.module_id,
    module: systemStore.modules.find((m) => m.id === rule.module_id),
  })
  const current = ruleRefs.value ?? []
  if (!current.includes(ref)) {
    setFieldValue('rule_refs', [...current, ref])
  }
}

// ---------------------------------------------------------------------------
// see_also multi-chip
// ---------------------------------------------------------------------------

const excludedSeeAlsoIds = computed(() => new Set([props.entry.id]))
const excludedSeeAlsoTerms = computed(() => new Set(seeAlso.value ?? []))

function addSeeAlso(entry: IndexEntry): void {
  const current = seeAlso.value ?? []
  if (!current.includes(entry.term)) {
    setFieldValue('see_also', [...current, entry.term])
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="onOpenChange">
    <DialogContent class="overflow-y-auto max-h-[calc(90dvh-12rem)] sm:max-h-[95dvh]">
      <DialogHeader>
        <DialogTitle>Edit Index Entry</DialogTitle>
        <DialogDescription class="sr-only"
          >Edit the term, parent, definition, notes, rule references and see also links
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="onSubmit">
        <FieldGroup class="">
          <!-- Term -->
          <Field>
            <FieldLabel for="entry-term">Term</FieldLabel>
            <Input id="entry-term" v-model="term" v-bind="termAttrs" placeholder="Term" />
            <div v-if="errors.term" class="text-destructive text-sm">{{ errors.term }}</div>
          </Field>

          <!-- Parent -->
          <ParentPicker
            :selected="selectedParent"
            :error="errors.parent_id"
            @clear="clearParent"
          >
            <template #selected="{ parent }">
              <span class="text-foreground/80 min-w-0 truncate">{{ parent.term }}</span>
            </template>

            <template #search>
              <IndexEntrySearchInput
                :module-id="props.entry.module_id"
                :excluded-ids="excludedParentIds"
                :root-only="true"
                @select="selectParent"
              />
            </template>
          </ParentPicker>

          <!-- Rule refs -->
          <Field>
            <FieldLabel>Rule References</FieldLabel>

            <!-- Chips -->
            <TagsInput
              v-if="(ruleRefs ?? []).length"
              :model-value="ruleRefs ?? []"
              :add-on-keys="[]"
              @update:model-value="setFieldValue('rule_refs', $event as string[])"
            >
              <TagsInputItem
                v-for="ref in ruleRefs ?? []"
                :key="ref"
                :value="ref"
                class="h-auto rounded bg-muted px-2 py-0.5 font-mono text-xs text-primary"
              >
                <TagsInputItemText />
                <TagsInputItemDelete />
              </TagsInputItem>
            </TagsInput>

            <!-- Search input + floating dropdown -->
            <RuleSearchInput
              :module-id="props.entry.module_id"
              scope="system"
              :excluded-ids="excludedRuleIds"
              @select="addRuleRef"
            />

            <div v-if="errors.rule_refs" class="text-destructive text-sm">
              {{ errors.rule_refs }}
            </div>
          </Field>

          <!-- See also -->
          <Field>
            <FieldLabel>See Also</FieldLabel>

            <!-- Chips -->
            <TagsInput
              v-if="(seeAlso ?? []).length"
              :model-value="seeAlso ?? []"
              :add-on-keys="[]"
              @update:model-value="setFieldValue('see_also', $event as string[])"
            >
              <TagsInputItem
                v-for="t in seeAlso ?? []"
                :key="t"
                :value="t"
                class="h-auto rounded bg-muted px-2 py-0.5 text-xs italic text-foreground/80"
              >
                <TagsInputItemText />
                <TagsInputItemDelete />
              </TagsInputItem>
            </TagsInput>

            <!-- Search input + floating dropdown -->
            <IndexEntrySearchInput
              :module-id="props.entry.module_id"
              :excluded-ids="excludedSeeAlsoIds"
              :excluded-terms="excludedSeeAlsoTerms"
              :root-only="true"
              @select="addSeeAlso"
            />

            <div v-if="errors.see_also" class="text-destructive text-sm">{{ errors.see_also }}</div>
          </Field>

          <!-- Definition -->
          <Field>
            <FieldLabel for="entry-definition">Definition</FieldLabel>
            <Textarea
              id="entry-definition"
              v-model="definition"
              v-bind="definitionAttrs"
              rows="4"
              placeholder="Definition…"
            />
            <div v-if="errors.definition" class="text-destructive text-sm">
              {{ errors.definition }}
            </div>
          </Field>

          <!-- Notes -->
          <Field>
            <FieldLabel for="entry-notes">Notes</FieldLabel>
            <Textarea
              id="entry-notes"
              v-model="notes"
              v-bind="notesAttrs"
              rows="3"
              placeholder="Notes…"
            />
            <div v-if="errors.notes" class="text-destructive text-sm">{{ errors.notes }}</div>
          </Field>
        </FieldGroup>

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
