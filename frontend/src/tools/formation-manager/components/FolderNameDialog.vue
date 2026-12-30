<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'

const props = withDefaults(
  defineProps<{
    open: boolean
    mode: 'create' | 'rename'
    sideName: string
    existingFolders: string[]
    initialName?: string
  }>(),
  { initialName: '' },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [name: string]
}>()

useModalShortcutGuard(() => props.open)

const name = ref(props.initialName)
const error = ref<string | null>(null)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    name.value = props.initialName
    error.value = null
  },
  { immediate: true },
)

function close(): void {
  emit('update:open', false)
}

function submit(): void {
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = 'Folder name cannot be empty.'
    return
  }
  if (props.mode === 'rename' && trimmed === props.initialName) {
    close()
    return
  }
  const duplicate = props.existingFolders.some(
    (folder) =>
      folder === trimmed && !(props.mode === 'rename' && folder === props.initialName),
  )
  if (duplicate) {
    error.value = `A folder named “${trimmed}” already exists on ${props.sideName}.`
    return
  }
  emit('submit', trimmed)
  close()
}
</script>

<template>
  <Dialog v-if="props.open" :open="true" @update:open="emit('update:open', $event)">
    <DialogContent
      data-test="folder-name-dialog"
      :data-mode="props.mode"
      class="sm:max-w-sm"
    >
      <DialogHeader>
        <DialogTitle>{{ props.mode === 'create' ? 'New folder' : 'Rename folder' }}</DialogTitle>
        <DialogDescription>
          {{
            props.mode === 'create'
              ? `Create a folder on the ${props.sideName} side.`
              : `Rename “${props.initialName}” on the ${props.sideName} side.`
          }}
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-1.5" @submit.prevent="submit">
        <label
          for="folder-name-input"
          class="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Folder name
        </label>
        <input
          id="folder-name-input"
          v-model="name"
          data-test="folder-name-input"
          type="text"
          autocomplete="off"
          class="h-8 w-full rounded border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary/60"
          aria-label="Folder name"
          placeholder="Folder name"
          :aria-invalid="error !== null"
          :aria-describedby="error ? 'folder-name-error' : undefined"
        />
        <p
          v-if="error"
          id="folder-name-error"
          data-test="folder-name-error"
          role="alert"
          class="text-[10px] text-destructive"
        >
          {{ error }}
        </p>
        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            data-test="folder-name-cancel"
            class="inline-flex h-8 items-center rounded border border-border bg-secondary px-3 text-xs font-semibold text-muted-foreground transition-colors active:bg-muted"
            aria-label="Cancel folder name"
            title="Cancel"
            @click="close"
          >
            Cancel
          </button>
          <button
            type="button"
            data-test="folder-name-save"
            class="inline-flex h-8 items-center rounded border border-primary/60 bg-primary/15 px-3 text-xs font-semibold text-primary transition-colors active:bg-primary/25"
            :aria-label="
              props.mode === 'create'
                ? `Create ${props.sideName} folder`
                : `Rename ${props.initialName} folder`
            "
            :title="props.mode === 'create' ? 'Create folder' : 'Rename folder'"
            @click="submit"
          >
            {{ props.mode === 'create' ? 'Create' : 'Rename' }}
          </button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
