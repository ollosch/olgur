<script setup lang="ts">
import { computed } from 'vue'
import type { SopNestedListMode, SopTopicGroup } from '@/types/sop'

const props = withDefaults(
  defineProps<{
    groups: SopTopicGroup[]
    hiddenTopics: string[]
    effectiveNestedListMode: SopNestedListMode
    hasNestedLists: boolean
    expandedGroups: ReadonlySet<string>
    saving?: boolean
  }>(),
  { saving: false },
)

const emit = defineEmits<{
  'update:hiddenTopics': [hiddenTopics: string[]]
  'update:nestedLists': [mode: SopNestedListMode]
  toggleGroupExpand: [slug: string]
  save: []
  reset: []
}>()

const hiddenSet = computed(() => new Set(props.hiddenTopics))

function isVisible(slug: string): boolean {
  return !hiddenSet.value.has(slug)
}

function groupAllVisible(group: SopTopicGroup): boolean {
  return group.topics.every((topic) => isVisible(topic.slug))
}

function groupPartiallyHidden(group: SopTopicGroup): boolean {
  const hiddenCount = group.topics.filter((topic) => !isVisible(topic.slug)).length
  return hiddenCount > 0 && hiddenCount < group.topics.length
}

function emitHidden(next: Set<string>): void {
  emit('update:hiddenTopics', [...next])
}

function toggleTopic(slug: string): void {
  const next = new Set(props.hiddenTopics)
  if (next.has(slug)) next.delete(slug)
  else next.add(slug)
  emitHidden(next)
}

function toggleGroup(group: SopTopicGroup): void {
  if (group.topics.length === 0) {
    toggleTopic(group.slug)
    return
  }

  const next = new Set(props.hiddenTopics)
  const allVisible = groupAllVisible(group)
  for (const topic of group.topics) {
    if (allVisible) next.add(topic.slug)
    else next.delete(topic.slug)
  }
  emitHidden(next)
}

function selectNestedListMode(mode: SopNestedListMode): void {
  emit('update:nestedLists', mode)
}
</script>

<template>
  <div
    data-sop-settings
    role="dialog"
    aria-label="Sequence of Play settings"
    class="absolute top-full right-0 z-50 mt-1 max-h-96 w-72 overflow-y-auto rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
  >
    <div v-if="groups.length > 0" data-sop-topics class="space-y-2">
      <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
        Topics
      </p>

      <div
        v-for="group in groups"
        :key="group.slug"
        :data-sop-topic-group="group.slug"
        class="space-y-1"
      >
        <div v-if="group.topics.length > 0" class="flex items-center gap-1">
          <button
            type="button"
            :data-sop-group-expand="group.slug"
            :aria-expanded="expandedGroups.has(group.slug)"
            :aria-label="`${expandedGroups.has(group.slug) ? 'Collapse' : 'Expand'} ${group.label}`"
            class="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            @click="emit('toggleGroupExpand', group.slug)"
          >
            <svg
              class="h-3 w-3 transition-transform"
              :class="expandedGroups.has(group.slug) ? 'rotate-90' : ''"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              :data-sop-group-checkbox="group.slug"
              :checked="groupAllVisible(group)"
              :indeterminate.prop="groupPartiallyHidden(group)"
              class="size-3.5 shrink-0 accent-primary"
              @change="toggleGroup(group)"
            />
            <span class="truncate">{{ group.label }}</span>
            <span class="shrink-0 text-muted-foreground">{{ group.ref }}</span>
          </label>
        </div>

        <label v-else class="flex min-w-0 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            :data-sop-topic-checkbox="group.slug"
            :checked="isVisible(group.slug)"
            class="size-3.5 shrink-0 accent-primary"
            @change="toggleTopic(group.slug)"
          />
          <span class="truncate">{{ group.label }}</span>
          <span class="shrink-0 text-muted-foreground">{{ group.ref }}</span>
        </label>

        <div
          v-if="group.topics.length > 0 && expandedGroups.has(group.slug)"
          :data-sop-group-topics="group.slug"
          class="ml-6 space-y-1"
        >
          <label
            v-for="topic in group.topics"
            :key="topic.slug"
            class="flex min-w-0 cursor-pointer items-center gap-2"
          >
            <input
              type="checkbox"
              :data-sop-topic-checkbox="topic.slug"
              :checked="isVisible(topic.slug)"
              class="size-3.5 shrink-0 accent-primary"
              @change="toggleTopic(topic.slug)"
            />
            <span class="truncate">{{ topic.label }}</span>
            <span class="shrink-0 text-muted-foreground">{{ topic.ref }}</span>
          </label>
        </div>
      </div>
    </div>

    <div
      v-if="hasNestedLists"
      data-sop-nested-lists
      class="space-y-2"
      :class="groups.length > 0 ? 'mt-3 border-t border-border pt-3' : ''"
    >
      <p class="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
        Nested lists
      </p>
      <div
        role="group"
        aria-label="Nested list presentation"
        class="inline-flex overflow-hidden rounded-md border border-border"
      >
        <button
          type="button"
          data-sop-nested-mode="inline"
          :aria-pressed="effectiveNestedListMode === 'inline'"
          class="px-2 py-1 transition-colors"
          :class="
            effectiveNestedListMode === 'inline'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          "
          @click="selectNestedListMode('inline')"
        >
          Inline
        </button>
        <button
          type="button"
          data-sop-nested-mode="popup"
          :aria-pressed="effectiveNestedListMode === 'popup'"
          class="px-2 py-1 transition-colors"
          :class="
            effectiveNestedListMode === 'popup'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          "
          @click="selectNestedListMode('popup')"
        >
          Popup
        </button>
      </div>
    </div>

    <div class="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
      <button
        type="button"
        data-sop-reset
        class="rounded px-2 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        @click="emit('reset')"
      >
        Reset
      </button>
      <button
        type="button"
        data-sop-save
        :disabled="saving"
        class="rounded bg-primary px-2 py-1 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        @click="emit('save')"
      >
        {{ saving ? 'Saving…' : 'Save' }}
      </button>
    </div>
  </div>
</template>
