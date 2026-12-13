<script setup lang="ts">
import { useRouter, useRoute } from 'vue-router'
import { useHistoryStore } from '@/stores/history'
import { useContentStore } from '@/stores/content'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Clock } from '@lucide/vue'
import RuleContent from '@/components/RuleContent.vue'
import type { HistoryEntry } from '@/stores/history'

const router = useRouter()
const route = useRoute()
const historyStore = useHistoryStore()
const contentStore = useContentStore()

/** The Rule id resolves to the Module that owns the current copy of the Rule. */
function moduleIdFor(entry: HistoryEntry): string | undefined {
  return contentStore.rulesById.get(entry.id)?.module_id
}

async function open(entry: HistoryEntry): Promise<void> {
  const outcome = await contentStore.switchViewMode(entry.mode, {
    openRule: { id: entry.id, number: entry.number },
  })
  if (!outcome.ok || !outcome.ruleId) return

  const systemId = route.params['systemId'] as string
  router.push({ name: 'system-rule', params: { systemId, ruleId: outcome.ruleId } })
}

function relativeTime(date: Date): string {
  const diff = Date.now() - date.getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}
</script>

<template>
  <ScrollArea class="h-full">
    <div class="py-2">
      <div
        v-if="historyStore.currentSystemEntries.length === 0"
        class="px-4 py-4 text-xs text-muted-foreground text-center"
      >
        No history yet.
      </div>

      <button
        v-for="entry in historyStore.currentSystemEntries"
        :key="entry.id + entry.mode + entry.viewedAt.getTime()"
        class="w-full flex items-start gap-2 px-3 py-2 hover:bg-muted/30 transition-colors text-left"
        @click="open(entry)"
      >
        <Clock class="w-3 h-3 mt-0.5 shrink-0 text-muted-foreground" />
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline gap-2">
            <span class="font-mono text-xs text-primary shrink-0">{{ entry.number }}</span>
            <RuleContent
              class="text-xs text-foreground truncate"
              :content="entry.title"
              :module-id="moduleIdFor(entry)"
            />
            <span
              v-if="entry.mode === 'draft'"
              class="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400"
            >
              Draft
            </span>
          </div>
          <span class="text-[10px] text-muted-foreground">{{ relativeTime(entry.viewedAt) }}</span>
        </div>
      </button>
    </div>
  </ScrollArea>
</template>
