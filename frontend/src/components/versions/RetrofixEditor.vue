<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { useRetrofix } from '@/composables/useRetrofix'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import type { Rule } from '@/types/domain'

interface Props {
  systemId: string
  moduleId: string
  versionId: string
  /** Human-readable version string, e.g. "1.4" — displayed in the dual-editor header. */
  versionString: string
  /** The draft rule being amended. */
  rule: Rule
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:dirty': [value: boolean]
  close: []
}>()

const {
  releasedContent,
  draftContent,
  hasDraft,
  isDiverged,
  isLoading,
  errors,
  loadReleasedContent,
  applyAmendment,
  applyDraftFix,
  cancel,
} = useRetrofix(props.systemId, props.moduleId, props.versionId, props.rule.id)

// ── Local state ──────────────────────────────────────────────────────────────

const isSaving = ref(false)
const loadFailed = ref(false)
const loaded = ref(false)
const portToDraft = ref(false)

/** Snapshots captured once loading succeeds — used for change-detection. */
const initialReleasedContent = ref('')
const initialDraftContent = ref('')

// ── Computed helpers ─────────────────────────────────────────────────────────

/**
 * Writable computed that keeps both refs in sync while in single-editor mode.
 * Binding a single <textarea> to this ensures `applyAmendment` and
 * `applyDraftFix` both see the user's edits.
 */
const singleEditorContent = computed({
  get: () => releasedContent.value,
  set: (val: string) => {
    releasedContent.value = val
    draftContent.value = val
  },
})

const releasedChanged = computed(() => releasedContent.value !== initialReleasedContent.value)
const draftChanged = computed(() => draftContent.value !== initialDraftContent.value)
const contentIsIdentical = computed(() => hasDraft.value && !isDiverged.value)

const dirty = computed(() => releasedChanged.value || draftChanged.value)
watch(dirty, (value) => emit('update:dirty', value))

/**
 * The editor layout is chosen from the comparison loaded on open and stays
 * fixed. A dual editor whose sides become equal keeps both panels open, so the
 * designer can keep editing either side; switching to a single editor here
 * would also mirror later keystrokes into both sides and make the panels
 * unrecoverable.
 */
const showSingleEditor = ref(true)

// ── Lifecycle ────────────────────────────────────────────────────────────────

onMounted(async () => {
  await loadReleasedContent()

  if (errors.value !== null) {
    loadFailed.value = true
  } else {
    initialReleasedContent.value = releasedContent.value
    initialDraftContent.value = draftContent.value
    showSingleEditor.value = !isDiverged.value || !hasDraft.value
  }

  loaded.value = true
})

onUnmounted(() => cancel())

// ── Save handlers ─────────────────────────────────────────────────────────────

/**
 * Applies the back-edit to the released snapshot. When the released and draft
 * fields matched before the amendment and the editor opted in, the same
 * correction is explicitly ported to the draft.
 */
async function handleSaveSingle(): Promise<void> {
  if (!releasedChanged.value || isSaving.value) return
  isSaving.value = true
  try {
    await applyAmendment()
    if (errors.value) return
    if (portToDraft.value) {
      await applyDraftFix()
    }
    if (!errors.value) {
      initialReleasedContent.value = releasedContent.value
      initialDraftContent.value = draftContent.value
      emit('close')
    }
  } finally {
    isSaving.value = false
  }
}

async function handleSaveAmendment(): Promise<void> {
  if (!releasedChanged.value || isSaving.value) return
  isSaving.value = true
  try {
    await applyAmendment()
    if (!errors.value) {
      initialReleasedContent.value = releasedContent.value
      emit('close')
    }
  } finally {
    isSaving.value = false
  }
}

async function handleSaveDraft(): Promise<void> {
  if (!draftChanged.value || isSaving.value) return
  isSaving.value = true
  try {
    await applyDraftFix()
    if (!errors.value) {
      initialDraftContent.value = draftContent.value
      emit('close')
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <!-- Loading state -->
  <div v-if="isLoading || !loaded" class="flex items-center justify-center py-8">
    <div class="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
  </div>

  <!-- Load error -->
  <div
    v-else-if="loadFailed"
    class="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
  >
    {{ errors?.['load'] ?? 'Failed to load released version content.' }}
  </div>

  <!-- Editor -->
  <div v-else class="space-y-4">
    <!-- ── Single editor (not diverged, or no draft Rule) ─────────────────── -->
    <template v-if="showSingleEditor">
      <p
        v-if="!hasDraft"
        class="text-xs text-muted-foreground"
        data-test="no-draft-notice"
      >
        No draft Rule is available to compare; this correction will amend only the released
        version.
      </p>

      <Textarea v-model="singleEditorContent" rows="8" />

      <label
        v-if="hasDraft"
        class="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground"
      >
        <Checkbox
          :model-value="portToDraft"
          @update:model-value="portToDraft = $event as boolean"
        />
        <span>
          Also apply this correction to the current draft
          <span class="block text-muted-foreground text-xs">
            The released and draft content are identical.
          </span>
        </span>
      </label>
    </template>

    <!-- ── Dual editor (diverged) ────────────────────────────────────────── -->
    <template v-else>
      <div class="grid grid-cols-2 gap-4">
        <!-- Released version (left) -->
        <div class="space-y-2">
          <div class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Released version ({{ versionString }})
          </div>
          <Textarea v-model="releasedContent" rows="10" />
        </div>

        <!-- Current draft (right) -->
        <div class="space-y-2">
          <div class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Current draft
          </div>
          <Textarea v-model="draftContent" rows="10" />
        </div>
      </div>

      <p v-if="contentIsIdentical" class="text-xs text-muted-foreground" data-test="identical-notice">
        Released and draft content are now identical.
      </p>
    </template>

    <!-- API errors -->
    <div
      v-if="errors !== null && !loadFailed"
      class="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      <div v-for="(msg, key) in errors" :key="String(key)">{{ msg }}</div>
    </div>

    <!-- ── Action buttons ─────────────────────────────────────────────────── -->
    <template v-if="showSingleEditor">
      <Button :disabled="!releasedChanged || isSaving" @click="handleSaveSingle">Save</Button>
    </template>

    <template v-else>
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          :disabled="!releasedChanged || isSaving"
          @click="handleSaveAmendment"
        >
          Apply to released version
        </Button>

        <Button variant="outline" :disabled="!draftChanged || isSaving" @click="handleSaveDraft">
          Apply to draft
        </Button>
      </div>
    </template>
  </div>
</template>
