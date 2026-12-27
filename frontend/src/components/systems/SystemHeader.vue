<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useGameDataPanelStore } from '@/stores/gameDataPanel'
import { useShortcutStore } from '@/stores/shortcut'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import { useMembershipStore } from '@/stores/membership'
import { isTerrainChartAvailableSystem } from '@/lib/terrainChart'
import { useOnline } from '@/composables/useOnline'
import { useRuleSelection } from '@/composables/useRuleSelection'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Menu,
  Search,
  ListOrdered,
  Swords,
  Table2,
  TriangleAlert,
  Settings,
  Map,
  Crosshair,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import ManageMembersDialog from '@/components/systems/ManageMembersDialog.vue'
import BrokenLinksDialog from '@/components/systems/BrokenLinksDialog.vue'
import ProofreadDialog from '@/components/systems/ProofreadDialog.vue'
import TablePickerDialog from '@/components/game-data/TablePickerDialog.vue'
import type { GameDatum } from '@/types/domain'
import { ref, computed, onBeforeUnmount } from 'vue'

const router = useRouter()
const authStore = useAuthStore()
const panelStore = useLeftPanelStore()
const gameDataPanel = useGameDataPanelStore()
const shortcutStore = useShortcutStore()
const systemStore = useSystemStore()
const contentStore = useContentStore()
const membershipStore = useMembershipStore()
const { offline, probe } = useOnline()
const { selectedRule } = useRuleSelection()

const manageMembersOpen = ref(false)
const brokenLinksOpen = ref(false)
const proofreadOpen = ref(false)
const retryingConnection = ref(false)

onBeforeUnmount(() => {
  gameDataPanel.closeTablePicker()
})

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

const activeSop = computed(() => contentStore.activeSop)
const activeFormationRoster = computed(() => contentStore.activeFormationRoster)

function toggleSop(): void {
  if (!activeSop.value) return
  gameDataPanel.toggleSop()
}

function toggleFormationManager(): void {
  if (!activeFormationRoster.value) return
  gameDataPanel.toggleFormationManager()
}

function openTable(table: GameDatum): void {
  gameDataPanel.openTable(table.id)
}

const isAslSystem = computed(() =>
  isTerrainChartAvailableSystem(systemStore.currentSystem?.slug),
)

function toggleTerrainChart(): void {
  gameDataPanel.toggleTerrainChart()
}

const hasTankData = computed(
  (): boolean =>
    contentStore.activeVehicles.length + contentStore.activeOrdnance.length > 0,
)

function toggleTankTool(): void {
  if (!hasTankData.value) return
  gameDataPanel.toggleTankTool()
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
  const previousRule = selectedRule.value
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
        @click="panelStore.toggleOpen()"
      >
        <Menu class="w-4 h-4" />
      </Button>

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
        v-if="activeSop !== null"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="gameDataPanel.sopOpen ? 'bg-muted text-primary hover:bg-muted hover:text-primary' : ''"
        :aria-pressed="gameDataPanel.sopOpen"
        title="SOP"
        data-test="sop-toolbar-button"
        @click="toggleSop"
      >
        <ListOrdered class="w-4 h-4" />
      </Button>

      <!-- Tables -->
      <Button
        v-if="contentStore.activeTables.length > 0"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="
          gameDataPanel.tablePickerOpen
            ? 'bg-muted text-primary hover:bg-muted hover:text-primary'
            : ''
        "
        :aria-pressed="gameDataPanel.tablePickerOpen"
        title="Tables"
        data-test="tables-toolbar-button"
        @click="gameDataPanel.openTablePicker()"
      >
        <Table2 class="w-4 h-4" />
      </Button>

      <!-- Formation Manager -->
      <Button
        v-if="activeFormationRoster !== null"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="
          gameDataPanel.formationManagerOpen
            ? 'bg-muted text-primary hover:bg-muted hover:text-primary'
            : ''
        "
        :aria-pressed="gameDataPanel.formationManagerOpen"
        title="Formation Manager"
        data-test="formation-manager-toolbar-button"
        @click="toggleFormationManager"
      >
        <Swords class="w-4 h-4" />
      </Button>

      <!-- Terrain Effects Chart (ASL only) -->
      <Button
        v-if="isAslSystem"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="
          gameDataPanel.terrainChartOpen
            ? 'bg-muted text-primary hover:bg-muted hover:text-primary'
            : ''
        "
        :aria-pressed="gameDataPanel.terrainChartOpen"
        title="Terrain Effects Chart"
        aria-label="Terrain Effects Chart"
        data-test="terrain-chart-toolbar-button"
        @click="toggleTerrainChart"
      >
        <Map class="w-4 h-4" />
      </Button>

      <!-- Tank Tool -->
      <Button
        v-if="hasTankData"
        variant="ghost"
        size="icon"
        class="w-8 h-8 shrink-0"
        :class="
          gameDataPanel.tankToolOpen
            ? 'bg-muted text-primary hover:bg-muted hover:text-primary'
            : ''
        "
        :aria-pressed="gameDataPanel.tankToolOpen"
        title="Tank Tool"
        aria-label="Tank Tool"
        data-test="tank-tool-toolbar-button"
        @click="toggleTankTool"
      >
        <Crosshair class="w-4 h-4" />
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
    v-model:open="gameDataPanel.tablePickerOpen"
    :tables="contentStore.activeTables"
    @select="openTable"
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
