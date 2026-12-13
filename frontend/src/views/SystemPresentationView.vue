<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ArrowLeft } from '@lucide/vue'
import { useModalShortcutGuard } from '@/composables/useModalShortcutGuard'
import type { PresentationSystem } from '@/types/domain'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const membershipStore = useMembershipStore()

const systemId = computed(() => route.params.systemId as string)
const presentation = ref<PresentationSystem | null>(null)
const loading = ref(true)
const unavailable = ref(false)
const joinOpen = ref(false)
const joining = ref(false)

useModalShortcutGuard(joinOpen)

const isMember = computed(() => !!membershipStore.membershipsBySystem[systemId.value])

const orderedModules = computed(() =>
  [...(presentation.value?.modules ?? [])].sort(
    (a, b) => Number(b.is_core) - Number(a.is_core) || a.sort_order - b.sort_order,
  ),
)

async function load(): Promise<void> {
  loading.value = true
  unavailable.value = false
  presentation.value = null

  try {
    const result = await systemStore.fetchPresentation(systemId.value)
    if (result.ok) {
      presentation.value = result.data
    } else {
      unavailable.value = true
    }
  } catch {
    unavailable.value = true
  } finally {
    loading.value = false
  }
}

async function refreshEntitlements(): Promise<void> {
  await Promise.all([
    membershipStore.fetchMemberships(),
    membershipStore.fetchSubscriptions(),
  ]).catch(() => undefined)
}

function openModule(moduleId: string): void {
  void router.push({ name: 'system-module', params: { systemId: systemId.value, moduleId } })
}

onMounted(async () => {
  await Promise.all([load(), refreshEntitlements()])
})
watch(systemId, async () => {
  await Promise.all([load(), refreshEntitlements()])
})

async function confirmJoin(): Promise<void> {
  joining.value = true
  try {
    const result = await membershipStore.joinSystem(systemId.value)
    if (!result.ok) {
      toast.error('Could not join this system. Please try again.')
      return
    }
    joinOpen.value = false
    toast.success('Payment simulated. You now have access to this system.')
  } catch {
    toast.error('Could not join this system. Self-service joining may be disabled.')
  } finally {
    joining.value = false
  }
}

function startReading(): void {
  router.push({ name: 'system', params: { systemId: systemId.value } })
}

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b border-border px-6 py-3 flex items-center gap-3">
      <Button variant="ghost" size="icon" class="w-8 h-8" aria-label="Back" @click="goBack()">
        <ArrowLeft class="w-4 h-4" />
      </Button>
      <span class="text-foreground font-semibold text-sm flex-1 truncate">
        {{ presentation?.name ?? '' }}
      </span>
    </header>

    <main class="max-w-4xl mx-auto px-6 py-8">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div
        v-else-if="unavailable"
        data-test="presentation-unavailable"
        class="text-muted-foreground text-sm"
      >
        This system presentation is not available.
      </div>

      <article v-else-if="presentation" class="space-y-8">
        <header class="flex flex-col sm:flex-row gap-6">
          <img
            v-if="presentation.cover_image"
            data-test="system-cover"
            :src="presentation.cover_image"
            :alt="presentation.name"
            class="w-full sm:w-48 h-48 object-cover rounded-lg border border-border shrink-0"
          />
          <div class="min-w-0 flex-1">
            <h1 class="text-foreground text-2xl font-semibold">{{ presentation.name }}</h1>
            <div class="text-xs text-muted-foreground mt-1">{{ presentation.slug }}</div>
            <p
              v-if="presentation.description"
              class="text-sm text-muted-foreground mt-3 whitespace-pre-line"
            >
              {{ presentation.description }}
            </p>
            <div class="mt-4 flex items-center gap-2">
              <Button
                v-if="!isMember"
                data-test="join-button"
                :disabled="joining"
                @click="joinOpen = true"
              >
                Join
              </Button>
              <template v-else>
                <Badge variant="secondary" data-test="member-badge">Member</Badge>
                <Button data-test="start-reading" @click="startReading()">Start reading</Button>
              </template>
            </div>
          </div>
        </header>

        <section data-test="presentation-modules">
          <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-3">Modules</h2>
          <p v-if="orderedModules.length === 0" class="text-sm text-muted-foreground">
            No modules yet.
          </p>
          <div v-else class="space-y-2">
            <div
              v-for="module in orderedModules"
              :key="module.id"
              data-test="presentation-module"
              class="flex items-center gap-3 px-4 py-3 rounded-lg border border-border bg-card cursor-pointer hover:bg-muted/30 transition-colors"
              role="button"
              tabindex="0"
              @click="openModule(module.id)"
              @keydown.enter.prevent="openModule(module.id)"
              @keydown.space.prevent="openModule(module.id)"
            >
              <img
                v-if="module.cover_image"
                data-test="module-cover"
                :src="module.cover_image"
                :alt="module.name"
                class="w-12 h-12 object-cover rounded shrink-0"
              />
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-foreground font-medium">{{ module.name }}</span>
                  <Badge v-if="module.is_core" variant="secondary" class="text-xs">core</Badge>
                </div>
                <div
                  v-if="module.description"
                  class="text-xs text-muted-foreground mt-0.5 line-clamp-2"
                >
                  {{ module.description }}
                </div>
              </div>
              <Badge v-if="module.released" variant="secondary" class="text-xs shrink-0">
                {{
                  module.latest_released_version
                    ? `Released v${module.latest_released_version}`
                    : 'Released'
                }}
              </Badge>
              <Badge v-else variant="outline" class="text-xs shrink-0">Not released</Badge>
            </div>
          </div>
        </section>
      </article>
    </main>

    <Dialog v-model:open="joinOpen">
      <DialogContent data-test="payment-dialog">
        <DialogHeader>
          <DialogTitle>Simulated payment</DialogTitle>
          <DialogDescription>
            This is a simulated payment. No money will be charged, but joining grants real access to
            {{ presentation?.name ?? 'this system' }}.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" :disabled="joining" @click="joinOpen = false">Cancel</Button>
          <Button data-test="confirm-payment" :disabled="joining" @click="confirmJoin()">
            Confirm payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
