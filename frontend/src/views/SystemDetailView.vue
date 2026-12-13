<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSystemStore } from '@/stores/system'
import { useMembershipStore } from '@/stores/membership'
import { useContentStore } from '@/stores/content'

import { Button } from '@/components/ui/button'
import ModuleCard from '@/components/systems/ModuleCard.vue'
import { ArrowLeft, Settings } from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()
const membershipStore = useMembershipStore()
const contentStore = useContentStore()

const systemId = computed(() => route.params.systemId as string)
const loading = ref(true)

const system = computed(() =>
  systemStore.currentSystem?.id === systemId.value ? systemStore.currentSystem : null,
)
const canManageSystem = computed(() => system.value?.permissions?.['system.manage'] ?? false)

const modules = computed(() => (system.value ? systemStore.modules : []))

const orderedModules = computed(() =>
  [...modules.value].sort(
    (a, b) => Number(b.is_core) - Number(a.is_core) || a.sort_order - b.sort_order,
  ),
)

const myModules = computed(() =>
  orderedModules.value.filter((m) => !!membershipStore.subscriptions[m.id]),
)

const otherModules = computed(() =>
  orderedModules.value.filter((m) => !membershipStore.subscriptions[m.id]),
)

const activeModuleIds = computed(() => new Set(contentStore.activeModules.map((m) => m.id)))

async function load(): Promise<void> {
  loading.value = true
  const id = systemId.value

  if (systemStore.currentSystem?.id !== id) {
    // These admin views live outside the reader; end any session left by the
    // previous System so its background entry cannot block this one.
    systemStore.cancelSystemEntry()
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
watch(systemId, load)

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}

function openModule(moduleId: string): void {
  void router.push({ name: 'system-module', params: { systemId: systemId.value, moduleId } })
}

function editModule(moduleId: string): void {
  void router.push({
    name: 'system-module-edit',
    params: { systemId: systemId.value, moduleId },
  })
}

function editSystem(): void {
  void router.push({ name: 'system-edit', params: { systemId: systemId.value } })
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b border-border px-6 py-3 flex items-center gap-3">
      <Button variant="ghost" size="icon" class="w-8 h-8" aria-label="Back" @click="goBack()">
        <ArrowLeft class="w-4 h-4" />
      </Button>
      <span class="text-foreground font-semibold text-sm flex-1 truncate">
        {{ system?.name ?? '' }}
      </span>
      <Button
        v-if="canManageSystem"
        variant="ghost"
        size="icon"
        class="w-8 h-8"
        title="Edit system"
        aria-label="Edit system"
        data-test="system-edit-gear"
        @click="editSystem()"
      >
        <Settings class="w-4 h-4" />
      </Button>
    </header>

    <main class="max-w-4xl mx-auto px-6 py-8">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div v-else class="space-y-8">
        <section data-test="my-modules">
          <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-3">My Modules</h2>
          <p v-if="myModules.length === 0" class="text-sm text-muted-foreground">No modules yet.</p>
          <div v-else class="grid gap-2 sm:grid-cols-2">
            <ModuleCard
              v-for="mod in myModules"
              :key="mod.id"
              :module="mod"
              :active="activeModuleIds.has(mod.id)"
              :can-edit="contentStore.canManageModule(mod.id)"
              @select="openModule"
              @edit="editModule"
            />
          </div>
        </section>

        <section data-test="other-modules">
          <h2 class="text-xs text-muted-foreground uppercase tracking-widest mb-3">
            Other Modules
          </h2>
          <p v-if="otherModules.length === 0" class="text-sm text-muted-foreground">
            No other modules.
          </p>
          <div v-else class="grid gap-2 sm:grid-cols-2">
            <ModuleCard
              v-for="mod in otherModules"
              :key="mod.id"
              :module="mod"
              :active="activeModuleIds.has(mod.id)"
              :can-edit="contentStore.canManageModule(mod.id)"
              @select="openModule"
              @edit="editModule"
            />
          </div>
        </section>
      </div>
    </main>
  </div>
</template>
