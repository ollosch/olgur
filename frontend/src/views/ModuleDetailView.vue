<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'
import { useVersionStatus } from '@/composables/useVersionStatus'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import VersionStatusBadge from '@/components/versions/VersionStatusBadge.vue'
import { ArrowLeft } from '@lucide/vue'
import type { PresentationSystem } from '@/types/domain'

interface MetadataEntry {
  key: string
  label: string
  value: string
}

interface DisplayModule {
  id: string
  slug: string
  name: string
  description: string | null
  coverImage: string | null
  isCore: boolean
}

type SubscriptionAction = 'subscribe' | 'unsubscribe'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const membershipStore = useMembershipStore()
const contentStore = useContentStore()

const systemId = computed(() => route.params.systemId as string)
const moduleId = computed(() => route.params.moduleId as string)
const loading = ref(true)

const presentation = ref<PresentationSystem | null>(null)

const system = computed(() => systemStore.currentSystem)
const module = computed(() => systemStore.modules.find((m) => m.id === moduleId.value))
const presentationModule = computed(
  () => presentation.value?.modules.find((m) => m.id === moduleId.value) ?? null,
)

const isMember = computed(() => !!membershipStore.membershipsBySystem[systemId.value])
const isSubscribed = computed(() => !!membershipStore.subscriptions[moduleId.value])
const isCore = computed(() => displayModule.value?.isCore ?? false)

const systemName = computed(
  () => presentation.value?.name ?? systemStore.currentSystem?.name ?? 'this system',
)

const displayModule = computed((): DisplayModule | null => {
  const full = module.value
  if (full) {
    const raw = full.config?.['cover_image']
    return {
      id: full.id,
      slug: full.slug,
      name: full.name,
      description: full.description,
      coverImage: typeof raw === 'string' && raw.length > 0 ? raw : null,
      isCore: full.is_core,
    }
  }

  const redacted = presentationModule.value
  if (redacted) {
    return {
      id: redacted.id,
      slug: redacted.slug,
      name: redacted.name,
      description: redacted.description,
      coverImage: redacted.cover_image,
      isCore: redacted.is_core,
    }
  }

  return null
})

const releasedLabel = computed((): string | null => {
  const redacted = presentationModule.value
  if (isMember.value || !redacted) return null
  if (!redacted.released) return 'Not released'
  return redacted.latest_released_version
    ? `Released v${redacted.latest_released_version}`
    : 'Released'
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

// ── Simulated payment dialogs ────────────────────────────────────────────────

const joinOpen = ref(false)
const joining = ref(false)

const action = ref<SubscriptionAction | null>(null)
const actionOpen = ref(false)
const submitting = ref(false)

const actionTitle = computed(() =>
  action.value === 'subscribe' ? 'Simulated payment' : 'Confirm unsubscribe',
)
const actionDescription = computed(() => {
  const name = displayModule.value?.name ?? 'this module'
  return action.value === 'subscribe'
    ? `This is a simulated payment. No money will be charged, but subscribing grants real access to ${name}.`
    : `Your subscription to ${name} will be removed. You can subscribe again later.`
})
const actionConfirmLabel = computed(() =>
  action.value === 'subscribe' ? 'Confirm payment' : 'Unsubscribe',
)

function startAction(next: SubscriptionAction): void {
  action.value = next
  actionOpen.value = true
}

async function confirmAction(): Promise<void> {
  if (action.value === null) return

  const current = action.value
  submitting.value = true
  try {
    const result =
      current === 'subscribe'
        ? await membershipStore.subscribeToModule(systemId.value, moduleId.value)
        : await membershipStore.unsubscribeFromModule(systemId.value, moduleId.value)

    if (result.ok) {
      actionOpen.value = false
      action.value = null
      toast.success(
        current === 'subscribe'
          ? 'Payment simulated. You are now subscribed.'
          : 'Unsubscribed from this module.',
      )
    }
  } finally {
    submitting.value = false
  }
}

async function confirmJoin(): Promise<void> {
  joining.value = true
  try {
    const result = await membershipStore.joinSystem(systemId.value)
    if (result.ok) {
      joinOpen.value = false
      toast.success('Payment simulated. You now have access to this system.')
      await load()
    }
  } finally {
    joining.value = false
  }
}

// ── Loading ──────────────────────────────────────────────────────────────────

async function load(): Promise<void> {
  loading.value = true
  const id = systemId.value

  presentation.value = null

  await Promise.all([
    membershipStore.fetchMemberships(),
    membershipStore.fetchSubscriptions(),
  ])

  if (isMember.value) {
    if (systemStore.currentSystem?.id !== id || systemStore.modules.length === 0) {
      await systemStore.enterSystem(id)
    }

    await contentStore.fetchManifest(id)
  } else {
    const result = await systemStore.fetchPresentation(id)
    if (result.ok) {
      presentation.value = result.data
    }
  }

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
        {{ displayModule?.name ?? system?.name ?? '' }}
      </span>
    </header>

    <main class="max-w-3xl mx-auto px-6 py-8">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div v-else-if="!displayModule" data-test="module-not-found" class="space-y-3">
        <p class="text-sm text-muted-foreground">This module could not be found.</p>
        <Button variant="link" class="px-0" @click="goToDetails()">Back to system details</Button>
      </div>

      <article v-else class="space-y-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
          <img
            v-if="displayModule.coverImage"
            data-test="module-cover"
            :src="displayModule.coverImage"
            :alt="displayModule.name"
            class="w-full sm:w-32 h-32 object-cover rounded-lg border border-border shrink-0"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h1 data-test="module-name" class="text-xl font-semibold text-foreground">
                {{ displayModule.name }}
              </h1>
              <Badge v-if="displayModule.isCore" variant="secondary" class="text-xs">core</Badge>
              <VersionStatusBadge
                v-if="isMember"
                :module-id="displayModule.id"
                show-details
              />
              <Badge v-else-if="releasedLabel" variant="secondary" class="text-xs">
                {{ releasedLabel }}
              </Badge>
            </div>
            <div class="text-xs text-muted-foreground mt-0.5">{{ displayModule.slug }}</div>
            <p v-if="displayModule.description" class="text-sm text-muted-foreground mt-2">
              {{ displayModule.description }}
            </p>
          </div>
        </div>

        <section
          v-if="!isMember"
          data-test="join-prompt"
          class="rounded-lg border border-border bg-card p-4"
        >
          <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-2">
            Join to subscribe
          </h2>
          <p class="text-sm text-foreground">
            You need a membership in {{ systemName }} before you can subscribe to this module.
          </p>
          <Button data-test="join-button" size="sm" class="mt-3" @click="joinOpen = true">
            Join {{ systemName }}
          </Button>
        </section>

        <template v-else>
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
                  data-test="unsubscribe-button"
                  variant="outline"
                  size="sm"
                  class="mt-3"
                  @click="startAction('unsubscribe')"
                >
                  Unsubscribe
                </Button>
              </template>

              <template v-else>
                <Button
                  data-test="subscribe-button"
                  size="sm"
                  class="mt-3"
                  @click="startAction('subscribe')"
                >
                  Subscribe
                </Button>
              </template>
            </div>

            <div
              data-test="module-release-status"
              class="rounded-lg border border-border bg-card p-4"
            >
              <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-2">Release</h2>
              <p class="text-sm text-foreground flex items-center gap-2">
                {{ displayVersion }}
                <VersionStatusBadge :module-id="displayModule.id" />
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
        </template>
      </article>
    </main>

    <Dialog v-model:open="joinOpen">
      <DialogContent data-test="join-payment-dialog">
        <DialogHeader>
          <DialogTitle>Simulated payment</DialogTitle>
          <DialogDescription>
            This is a simulated payment. No money will be charged, but joining grants real access
            to {{ systemName }}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" :disabled="joining" @click="joinOpen = false">Cancel</Button>
          <Button data-test="join-confirm-payment" :disabled="joining" @click="confirmJoin()">
            Confirm payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="actionOpen">
      <DialogContent data-test="subscription-dialog">
        <DialogHeader>
          <DialogTitle>{{ actionTitle }}</DialogTitle>
          <DialogDescription>{{ actionDescription }}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" :disabled="submitting" @click="actionOpen = false">
            Cancel
          </Button>
          <Button
            data-test="confirm-subscription-action"
            :disabled="submitting"
            @click="confirmAction()"
          >
            {{ actionConfirmLabel }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
