<script setup lang="ts">
import { watch } from 'vue'
import { useForm } from 'vee-validate'
import { useSystemStore } from '@/stores/system'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { generateSlug } from '@/lib/utils'
import { useDialogMechanics } from '@/composables/useDialogMechanics'
import DiscardChangesDialog from '@/components/DiscardChangesDialog.vue'

interface Props {
  open: boolean
}

interface FormValues {
  name: string
  slug: string
  description: string
  global_rule_numbers: boolean
  toc_depth: number
  sort_rules_by: 'number' | 'sort_order'
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const systemStore = useSystemStore()
const { createSystem } = systemStore

const { defineField, handleSubmit, errors, setErrors, resetForm, meta } = useForm<FormValues>()

const { confirmOpen, submitting, onOpenChange, onCancel, onConfirmDiscard, runSubmit } =
  useDialogMechanics({
    open: () => props.open,
    dirty: () => meta.value.dirty,
    emitOpen: (open) => emit('update:open', open),
  })

const [name] = defineField('name')
const [slug] = defineField('slug')
const [description] = defineField('description')
const [globalRuleNumbers] = defineField('global_rule_numbers')
const [tocDepth] = defineField('toc_depth')
const [sortRulesBy] = defineField('sort_rules_by')

watch(name, (val) => {
  slug.value = generateSlug(val ?? '')
})

watch(
  () => props.open,
  (val) => {
    if (val) {
      resetForm({
        values: {
          name: '',
          slug: '',
          description: '',
          global_rule_numbers: false,
          toc_depth: 1,
          sort_rules_by: 'sort_order',
        },
      })
    }
  },
)

const onSubmit = handleSubmit(async (values) => {
  await runSubmit(async () => {
    const result = await createSystem({
      name: values.name,
      slug: values.slug,
      description: values.description,
      config: {
        global_rule_numbers: values.global_rule_numbers,
        toc_depth: values.toc_depth,
        sort_rules_by: values.sort_rules_by,
      },
    })

    if (!result.ok) {
      setErrors(result.errors)
      return false
    }

    return true
  })
})

function formError(key: string): string | undefined {
  return (errors.value as Record<string, string | undefined>)[key]
}
</script>

<template>
  <Dialog :open="props.open" @update:open="onOpenChange">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>New System</DialogTitle>
        <DialogDescription class="sr-only">Create a new rulebook system</DialogDescription>
      </DialogHeader>

      <form class="space-y-4" @submit.prevent="onSubmit">
        <div class="space-y-1.5">
          <Label for="sys-name">Name</Label>
          <Input id="sys-name" v-model="name" placeholder="My Rulebook System" />
          <p v-if="errors.name" class="text-destructive text-xs">
            {{ errors.name }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="sys-slug">Slug</Label>
          <Input id="sys-slug" v-model="slug" placeholder="my-rulebook-system" />
          <p v-if="errors.slug" class="text-destructive text-xs">
            {{ errors.slug }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="sys-description">Description</Label>
          <Input
            id="sys-description"
            v-model="description"
            placeholder="A short description (optional)"
          />
          <p v-if="errors.description" class="text-destructive text-xs">
            {{ errors.description }}
          </p>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center gap-2">
            <Checkbox
              id="sys-global-rule-numbers"
              :model-value="globalRuleNumbers"
              @update:model-value="globalRuleNumbers = $event as boolean"
            />
            <Label for="sys-global-rule-numbers">Global rule numbers</Label>
          </div>
          <p v-if="formError('config.global_rule_numbers')" class="text-destructive text-xs">
            {{ formError('config.global_rule_numbers') }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="sys-sort-rules-by">Sort Rules By</Label>
          <Select v-model="sortRulesBy">
            <SelectTrigger id="sys-sort-rules-by" class="w-full">
              <SelectValue placeholder="Sort rules by…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sort_order">Manual order</SelectItem>
              <SelectItem value="number">Rule number</SelectItem>
            </SelectContent>
          </Select>
          <p v-if="formError('config.sort_rules_by')" class="text-destructive text-xs">
            {{ formError('config.sort_rules_by') }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="sys-toc-depth">Table of Contents Depth</Label>
          <Input
            id="sys-toc-depth"
            v-model.number="tocDepth"
            type="number"
            min="1"
            placeholder="1"
          />
          <p v-if="formError('config.toc_depth')" class="text-destructive text-xs">
            {{ formError('config.toc_depth') }}
          </p>
        </div>

        <DialogFooter>
          <Button variant="ghost" type="button" @click="onCancel"> Cancel </Button>
          <Button type="submit" :disabled="submitting">Create</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  <DiscardChangesDialog v-model:open="confirmOpen" @confirm="onConfirmDiscard" />
</template>
