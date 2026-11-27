<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
import { useVersionStatus } from '@/composables/useVersionStatus'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import VersionStatusBadge from '@/components/versions/VersionStatusBadge.vue'
import { ArrowLeft } from '@lucide/vue'

interface MetadataEntry {
  key: string
  label: string
  value: string
}

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const membershipStore = useMembershipStore()
const contentStore = useContentStore()

const systemId = computed(() => route.params.systemId as string)
const moduleId = computed(() => route.params.moduleId as string)
const loading = ref(true)

const system = computed(() => systemStore.currentSystem)
const module = computed(() => systemStore.modules.find((m) => m.id === moduleId.value))

const isSubscribed = computed(() => !!membershipStore.subscriptions[moduleId.value])
const isCore = computed(() => module.value?.is_core ?? false)

const coverImage = computed((): string | null => {
  const raw = module.value?.config?.['cover_image']
  return typeof raw === 'string' && raw.length > 0 ? raw : null
})

function humanize(key: string): string {
  return key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

const metadataEntries = computed((): MetadataEntry[] => {
  const config = module.value?.config
  if (!config) return []

  return Object.entries(config)
    .filter(([key, value]) => {
      if (key === 'cover_image') return false
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        return false
      }
      return String(value).length > 0
    })
    .map(([key, value]) => ({
      key,
      label: humanize(key),
      value: String(value),
    }))
})

const { displayVersion, hasReleasedVersion, releasedAt } = useVersionStatus(() => moduleId.value)
const releasedDate = computed(() => (releasedAt.value ? releasedAt.value.slice(0, 10) : null))

const subscriptionStateLabel = computed(() => {
  if (isCore.value) return 'Included with membership'
  return isSubscribed.value ? 'Subscribed' : 'Not subscribed'
})

async function load(): Promise<void> {
  loading.value = true
  const id = systemId.value

  if (systemStore.currentSystem?.id !== id || systemStore.modules.length === 0) {
    await systemStore.enterSystem(id)
  }

  await Promise.all([
    membershipStore.fetchMemberships(),
    membershipStore.fetchSubscriptions(),
    contentStore.fetchManifest(id),
  ])

  loading.value = false
}

onMounted(load)
watch([systemId, moduleId], load)

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}

function goToDetails(): void {
  void router.push({ name: 'system-details', params: { systemId: systemId.value } })
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b border-border px-6 py-3 flex items-center gap-3">
      <Button variant="ghost" size="icon" class="w-8 h-8" aria-label="Back" @click="goBack()">
        <ArrowLeft class="w-4 h-4" />
      </Button>
      <span class="text-foreground font-semibold text-sm flex-1 truncate">
        {{ module?.name ?? system?.name ?? '' }}
      </span>
    </header>

    <main class="max-w-3xl mx-auto px-6 py-8">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div v-else-if="!module" data-test="module-not-found" class="space-y-3">
        <p class="text-sm text-muted-foreground">This module could not be found.</p>
        <Button variant="link" class="px-0" @click="goToDetails()">Back to system details</Button>
      </div>

      <article v-else class="space-y-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
          <img
            v-if="coverImage"
            data-test="module-cover"
            :src="coverImage"
            :alt="module.name"
            class="w-full sm:w-32 h-32 object-cover rounded-lg border border-border shrink-0"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h1 data-test="module-name" class="text-xl font-semibold text-foreground">
                {{ module.name }}
              </h1>
              <Badge v-if="module.is_core" variant="secondary" class="text-xs">core</Badge>
              <VersionStatusBadge :module-id="module.id" show-details />
            </div>
            <div class="text-xs text-muted-foreground mt-0.5">{{ module.slug }}</div>
            <p v-if="module.description" class="text-sm text-muted-foreground mt-2">
              {{ module.description }}
            </p>
          </div>
        </div>

        <section class="grid gap-4 sm:grid-cols-2">
          <div
            data-test="module-subscription-state"
            class="rounded-lg border border-border bg-card p-4"
          >
            <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-2">
              Subscription
            </h2>
            <p class="text-sm text-foreground">{{ subscriptionStateLabel }}</p>

            <template v-if="isCore">
              <p data-test="core-not-unsubscribable" class="text-xs text-muted-foreground mt-2">
                The core module is included with your membership and cannot be unsubscribed.
              </p>
            </template>

            <template v-else-if="isSubscribed">
              <Button
                data-test="unsubscribe-placeholder"
                variant="outline"
                size="sm"
                class="mt-3"
                disabled
              >
                Unsubscribe
              </Button>
              <p class="text-xs text-muted-foreground mt-1">
                Self-service unsubscribe arrives in a later update.
              </p>
            </template>

            <template v-else>
              <Button data-test="subscribe-placeholder" size="sm" class="mt-3" disabled>
                Subscribe
              </Button>
              <p class="text-xs text-muted-foreground mt-1">
                Self-service subscribe arrives in a later update.
              </p>
            </template>
          </div>

          <div data-test="module-release-status" class="rounded-lg border border-border bg-card p-4">
            <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-2">Release</h2>
            <p class="text-sm text-foreground flex items-center gap-2">
              {{ displayVersion }}
              <VersionStatusBadge :module-id="module.id" />
            </p>
            <p v-if="hasReleasedVersion && releasedDate" class="text-xs text-muted-foreground mt-1">
              Released {{ releasedDate }}
            </p>
          </div>
        </section>

        <section
          v-if="metadataEntries.length > 0"
          data-test="module-metadata"
          class="rounded-lg border border-border bg-card p-4"
        >
          <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-3">About</h2>
          <dl class="grid gap-3 sm:grid-cols-2">
            <div v-for="entry in metadataEntries" :key="entry.key">
              <dt class="text-xs text-muted-foreground uppercase tracking-widest">
                {{ entry.label }}
              </dt>
              <dd class="text-sm text-foreground">{{ entry.value }}</dd>
            </div>
          </dl>
        </section>
      </article>
    </main>
  </div>
</template>
