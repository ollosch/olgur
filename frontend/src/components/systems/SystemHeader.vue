<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { useLeftPanelResize } from '@/composables/useLeftPanelResize'
import { useOnline } from '@/composables/useOnline'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Menu, Search, ListOrdered, Table2, TriangleAlert, Settings } from '@lucide/vue'
import { toast } from 'vue-sonner'
import LeftPanelContent from '@/components/systems/LeftPanelContent.vue'
import ManageMembersDialog from '@/components/systems/ManageMembersDialog.vue'
import BrokenLinksDialog from '@/components/systems/BrokenLinksDialog.vue'
import ProofreadDialog from '@/components/systems/ProofreadDialog.vue'
import TablePickerDialog from '@/components/game-data/TablePickerDialog.vue'
import type { GameDatum, Rule } from '@/types/domain'
import { ref, computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { LEFT_PANEL_DOCK_QUERY } from '@/lib/utils'

interface Props {
  selectedRule: Rule | null
  hasSop: boolean
  sopOpen?: boolean
  tables?: GameDatum[]
}

const props = withDefaults(defineProps<Props>(), {
  sopOpen: false,
  tables: () => [],
})
const emit = defineEmits<{
  select: [rule: Rule]
  toggleModule: [id: string]
  togglePin: []
  openSop: []
  openTable: [table: GameDatum]
}>()

const router = useRouter()
const authStore = useAuthStore()
const appSettings = useAppSettingsStore()
const panelStore = useLeftPanelStore()
const shortcutStore = useShortcutStore()
const systemStore = useSystemStore()
const contentStore = useContentStore()
const membershipStore = useMembershipStore()
const { offline, probe } = useOnline()

const manageMembersOpen = ref(false)
const brokenLinksOpen = ref(false)
const proofreadOpen = ref(false)
const tablesPickerOpen = ref(false)
const retryingConnection = ref(false)

async function retryConnection(): Promise<void> {
  if (retryingConnection.value) return
  retryingConnection.value = true
  try {
    const reconnected = await probe()
    if (!reconnected) {
      toast.error('Still offline — could not reach the server.')
      return
    }

    const systemId = systemStore.currentSystem?.id ?? null
    if (!authStore.user) {
      await authStore.bootstrap()
      if (offline.value) {
        toast.error('Still offline — could not reach the server.')
        return
      }
    }
    if (systemId) await systemStore.enterSystem(systemId)
    toast.success('Back online.')
  } catch {
    toast.error('Still offline — could not reach the server.')
  } finally {
    retryingConnection.value = false
  }
}

// Shares the docked panel's remembered width and viewport bounds.
const {
  displaySize: leftPanelWidth,
  isDragging: leftPanelDragging,
  startResize: onLeftPanelDragStart,
} = useLeftPanelResize('overlay')

// Same predicate as the shell and shortcuts: while open, the panel is docked
// above the breakpoint or when pinned, and otherwise opens as an overlay.
const isWideLeftViewport = useMediaQuery(LEFT_PANEL_DOCK_QUERY)
const leftPanelDocked = computed(() => appSettings.sidebarPinned || isWideLeftViewport.value)
const leftOverlayOpen = computed(() => panelStore.open && !leftPanelDocked.value)

function toggleLeftPanel(): void {
  if (panelStore.open) {
    // Closing a pinned panel from the top-bar toggle also unpins it. On a narrow
    // screen reopening returns to the hovering overlay; on a wide screen it
    // still reopens docked.
    panelStore.open = false
    appSettings.sidebarPinned = false
  } else {
    panelStore.open = true
  }
}

function onLeftOverlayOpenChange(open: boolean): void {
  if (!open) panelStore.open = false
}

const canManageMembers = computed(
  () =>
    !contentStore.readOnly &&
    Boolean(systemStore.currentSystem?.permissions?.['membership.manage']),
)

const canProofread = computed(() => contentStore.canProofreadSystem)

/**
 * The "currently played" module selector. Only the non-core modules are
 * selectable — the core module is always active. With no selection the reader
 * is Core-only, so even a single non-core module must be selectable.
 */
const selectableModules = computed(() => systemStore.modules.filter((m) => !m.is_core))

const currentModuleLabel = computed(() => {
  const selectedId = contentStore.selectedModuleId
  if (!selectedId) return 'Core only'
  return selectableModules.value.find((m) => m.id === selectedId)?.name ?? 'Core only'
})

function selectModule(moduleId: string | null): void {
  const systemId = systemStore.currentSystem?.id
  if (!systemId) return
  void membershipStore.selectModule(systemId, moduleId)
}

const systemName = computed(() => {
  const system = systemStore.currentSystem
  if (!system) return ''
  return system.name.length <= 25 ? system.name : system.slug.toLocaleUpperCase()
})

async function onViewModeChange(value: string | number): Promise<void> {
  const previousRule = props.selectedRule
  const mode = String(value) as 'draft' | 'release'

  // One transaction owns availability, preparation, and the committed source.
  // The label flips only when the outcome says the target is ready.
  const outcome = await contentStore.switchViewMode(mode, {
    openRule: previousRule
      ? { id: previousRule.id, number: previousRule.number, moduleId: previousRule.module_id }
      : null,
  })
  if (!outcome.ok) return

  const systemId = systemStore.currentSystem?.id
  if (!previousRule || !systemId) return

  if (outcome.ruleId) {
    if (outcome.ruleId === previousRule.id) return
    void router.replace({
      name: 'system-rule',
      params: { systemId, ruleId: outcome.ruleId },
      query: router.currentRoute.value.query,
    })
    return
  }

  // The open Rule has no counterpart in the target source, so the route cannot
  // keep pointing at it. Go to the system TOC instead of showing "not found".
  void router.replace({ name: 'system', params: { systemId } })
}

function goToRootToc(): void {
  const systemId = systemStore.currentSystem?.id
  if (!systemId) return
  void router.push({ name: 'system', params: { systemId } })
}

async function logout(): Promise<void> {
  await authStore.logout()
  await router.push({ name: 'home' })
}
</script>

<template>
  <header class="border-b border-border px-3 py-2 flex items-center gap-2 shrink-0 h-[40px]">
    <!-- Left: panel toggle + system name -->
    <div class="flex items-center gap-2 shrink-0">
      <Button
        data-test="left-panel-trigger"
        variant="ghost"
        size="icon"
        :class="[
          'w-8 h-8',
          panelStore.open ? 'bg-muted text-primary hover:bg-muted hover:text-primary' : '',
        ]"
        :aria-pressed="panelStore.open"
        title="Left panel"
        @click="toggleLeftPanel"
      >
        <Menu class="w-4 h-4" />
      </Button>
      <Sheet :open="leftOverlayOpen" @update:open="onLeftOverlayOpenChange">
        <SheetContent
          side="left"
          :show-close-button="false"
          data-test="left-panel-overlay"
          class="w-auto gap-0 p-0 flex flex-col"
          :style="{ width: `${leftPanelWidth}px`, maxWidth: '100vw' }"
        >
          <LeftPanelContent
            :expanded-modules="panelStore.expandedModuleIds"
            :selected-rule="selectedRule"
            :pinned="appSettings.sidebarPinned"
            :focus-target="leftOverlayOpen"
            pinnable
            closable
            @toggle-module="emit('toggleModule', $event)"
            @select="emit('select', $event)"
            @toggle-pin="emit('togglePin')"
            @close="panelStore.open = false"
          />
          <div
            data-test="left-panel-overlay-resize"
            class="absolute top-0 right-0 z-10 h-full w-1 cursor-ew-resize touch-none transition-colors"
            :class="leftPanelDragging ? 'bg-primary/40' : 'hover:bg-primary/30'"
            @pointerdown="onLeftPanelDragStart"
          />
        </SheetContent>
      </Sheet>

      <button
        class="text-foreground font-semibold text-sm hover:text-primary transition-colors"
        title="Table of contents"
        @click="goToRootToc"
      >
        {{ systemName }}
      </button>
    </div>

    <!-- Center: toolbar button bar -->
    <div class="flex-1 min-w-0 flex items-center justify-center gap-1 overflow-hidden">
      <!-- Super-Search -->
      <Button
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        title="Search (⌘K)"
        @click="shortcutStore.overlayOpen = true"
      >
        <Search class="w-4 h-4" />
      </Button>

      <!-- Sequence of Play -->
      <Button
        v-if="props.hasSop"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="props.sopOpen ? 'bg-muted text-primary hover:bg-muted hover:text-primary' : ''"
        :aria-pressed="props.sopOpen"
        title="SOP"
        data-test="sop-toolbar-button"
        @click="emit('openSop')"
      >
        <ListOrdered class="w-4 h-4" />
      </Button>

      <!-- Tables -->
      <Button
        v-if="props.tables.length > 0"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="
          tablesPickerOpen ? 'bg-muted text-primary hover:bg-muted hover:text-primary' : ''
        "
        :aria-pressed="tablesPickerOpen"
        title="Tables"
        data-test="tables-toolbar-button"
        @click="tablesPickerOpen = true"
      >
        <Table2 class="w-4 h-4" />
      </Button>

      <!-- System ▾ -->
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="icon"
            class="w-8 h-8 shrink-0"
            title="System"
            data-test="system-menu"
          >
            <Settings class="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <template v-if="contentStore.readOnly && selectableModules.length > 0">
            <DropdownMenuLabel>Active module: {{ currentModuleLabel }}</DropdownMenuLabel>
            <DropdownMenuSeparator />
          </template>
          <template v-if="!contentStore.readOnly && selectableModules.length > 0">
            <DropdownMenuLabel>Active module: {{ currentModuleLabel }}</DropdownMenuLabel>
            <DropdownMenuItem data-module-id="all" @click="selectModule(null)">
              Core only
            </DropdownMenuItem>
            <DropdownMenuItem
              v-for="mod in selectableModules"
              :key="mod.id"
              :data-module-id="mod.id"
              @click="selectModule(mod.id)"
            >
              {{ mod.name }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </template>
          <DropdownMenuItem
            v-if="offline"
            data-test="retry-connection"
            :disabled="retryingConnection"
            @click="retryConnection"
          >
            {{ retryingConnection ? 'Retrying connection…' : 'Retry connection' }}
          </DropdownMenuItem>
          <DropdownMenuItem @click="router.push({ name: 'home' })"> Exit System </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem v-if="canManageMembers" @click="manageMembersOpen = true">
            Manage Members
          </DropdownMenuItem>
          <DropdownMenuItem v-if="contentStore.canLint" @click="brokenLinksOpen = true">
            <TriangleAlert class="w-4 h-4" />
            Broken Links
          </DropdownMenuItem>
          <DropdownMenuItem v-if="canProofread" @click="proofreadOpen = true">
            Proofread
          </DropdownMenuItem>
          <DropdownMenuSeparator
            v-if="canManageMembers || contentStore.canLint || canProofread"
          />
          <template v-if="authStore.user">
            <DropdownMenuItem @click="router.push({ name: 'profile' })">
              User Profile
            </DropdownMenuItem>
            <DropdownMenuItem @click="router.push({ name: 'settings' })">
              App Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem class="text-destructive" @click="logout"> Logout </DropdownMenuItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <!-- Right: draft/release tabs -->
    <Tabs
      v-if="contentStore.canSwitchView"
      :model-value="contentStore.effectiveViewMode"
      class="shrink-0"
      @update:model-value="onViewModeChange"
    >
      <TabsList class="h-7">
        <TabsTrigger
          value="draft"
          class="text-xs px-2 h-6"
          :disabled="!contentStore.draftSourceAvailable"
        >
          Draft
        </TabsTrigger>
        <TabsTrigger
          value="release"
          class="text-xs px-2 h-6"
          :disabled="!contentStore.releaseSourceAvailable"
        >
          Release
        </TabsTrigger>
      </TabsList>
    </Tabs>
  </header>

  <TablePickerDialog
    :open="tablesPickerOpen"
    :tables="props.tables"
    @update:open="tablesPickerOpen = $event"
    @select="emit('openTable', $event)"
  />

  <!-- Manage Members Dialog (lives here so manageMembersOpen state is local) -->
  <ManageMembersDialog
    v-if="systemStore.currentSystem"
    v-model:open="manageMembersOpen"
    :system-id="systemStore.currentSystem.id"
  />

  <!-- Broken Links Dialog -->
  <BrokenLinksDialog v-if="systemStore.currentSystem" v-model:open="brokenLinksOpen" />

  <!-- Proofread Dialog -->
  <ProofreadDialog v-if="systemStore.currentSystem" v-model:open="proofreadOpen" />
</template>
