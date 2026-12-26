import { ref } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useOnline } from '@/composables/useOnline'
import {
  addFormationToState,
  adjustFormationUnitSteps as adjustFormationUnitStepsInState,
  adjustIndependentUnitSteps as adjustIndependentUnitStepsInState,
  adjustSideUnassignedArtilleryPoints as adjustSideUnassignedArtilleryPointsInState,
  assignArtilleryPointToFormation,
  assignIndependentUnitToFormation,
  clearDone as clearDoneInState,
  clearFormationSupport as clearFormationSupportInState,
  createEmptyFormationState,
  createFormationFolder,
  deleteFormationFolder,
  findFormationState,
  loadFormationState,
  moveArtilleryPointBetweenFormations,
  removeFormationFromState,
  renameFormationFolder,
  serializeFormationState,
  setFormationDone as setFormationDoneInState,
  setFormationFolder as setFormationFolderInState,
  setFormationFatigue as setFormationFatigueInState,
  setFormationMsrBlockedLevel as setFormationMsrBlockedLevelInState,
  setFormationPreparedDefense as setFormationPreparedDefenseInState,
  setFormationSupportUnitIds as setFormationSupportUnitIdsInState,
  setFormationUnitStatus as setFormationUnitStatusInState,
  setFormationUnitSteps as setFormationUnitStepsInState,
  setIndependentUnitStatus as setIndependentUnitStatusInState,
  setIndependentUnitSteps as setIndependentUnitStepsInState,
  setSideUnassignedArtilleryPoints as setSideUnassignedArtilleryPointsInState,
  toggleFormationSupportUnit as toggleFormationSupportUnitInState,
  unassignArtilleryPointFromFormation,
  unassignIndependentUnit as unassignIndependentUnitInState,
} from '@/lib/formationState'
import { findRosterFormation } from '@/lib/formationRoster'
import { useAuthStore } from '@/stores/auth'
import type { ApiResource } from '@/types/domain'
import type {
  FormationFatigue,
  FormationMsrBlockedLevel,
  FormationRoster,
  FormationRosterFormation,
  FormationRosterIndependent,
  FormationRosterSide,
  FormationStateDocument,
  FormationUnitStatus,
} from '@/types/formation'

export type FormationManagerSaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

export interface FormationManagerModuleState {
  systemId: string
  document: FormationStateDocument
  selectedFormationId: string | null
  dirty: boolean
  saved: boolean
  savedStateId: string | null
  loadAttempted: boolean
  loading: boolean
  saving: boolean
  error: string | null
  warning: string | null
}

export interface FormationManagerStateResource {
  id: string
  name: string
  content: unknown
  created_at: string | null
  updated_at: string | null
}

function stateUrl(systemId: string, moduleId: string): string {
  return `/systems/${systemId}/modules/${moduleId}/formation-manager-state`
}

function firstError(errors: Record<string, string | string[]>): string | null {
  for (const value of Object.values(errors)) {
    const first = Array.isArray(value) ? value[0] : value
    if (typeof first === 'string' && first.length > 0) return first
  }
  return null
}

function describeRequestError(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.length > 0) return message
    const type = (error as { type?: unknown }).type
    if (type === 'network') return `${fallback} Check your connection and try again.`
    if (type === 'forbidden') return `${fallback} You do not have access to this module.`
  }
  return fallback
}

/**
 * Formation Manager working state scoped by Module id. Working and saved
 * metadata live in memory only and clear on System exit; explicit Save writes
 * one server slot per user, module, and tool.
 */
export const useFormationManagerStore = defineStore('formationManager', () => {
  const { get, put } = useApi()
  const { online } = useOnline()
  const authStore = useAuthStore()

  const moduleStates = ref<Record<string, FormationManagerModuleState>>({})
  const rosters = ref<Record<string, FormationRoster>>({})

  /**
   * Effective roster for a module. Once state exists, its embedded roster
   * snapshot is authoritative; the active module roster is only a fallback.
   */
  function rosterFor(moduleId: string): FormationRoster | null {
    return moduleStates.value[moduleId]?.document.roster ?? rosters.value[moduleId] ?? null
  }

  function rosterContextForFormation(
    moduleId: string,
    formationId: string,
  ): { rosterSide: FormationRosterSide; rosterFormation: FormationRosterFormation } | null {
    const roster = rosterFor(moduleId)
    if (!roster) return null
    const found = findRosterFormation(roster, formationId)
    if (!found) return null
    return { rosterSide: found.side, rosterFormation: found.formation }
  }

  function getModuleState(moduleId: string): FormationManagerModuleState | null {
    return moduleStates.value[moduleId] ?? null
  }

  function documentFor(moduleId: string): FormationStateDocument | null {
    return moduleStates.value[moduleId]?.document ?? null
  }

  function selectedFormationIdFor(moduleId: string): string | null {
    return moduleStates.value[moduleId]?.selectedFormationId ?? null
  }

  function ensureModuleState(moduleId: string, roster: FormationRoster, systemId = ''): void {
    rosters.value[moduleId] = roster
    if (moduleStates.value[moduleId]) {
      if (systemId && !moduleStates.value[moduleId].systemId) {
        moduleStates.value[moduleId].systemId = systemId
      }
      return
    }
    moduleStates.value[moduleId] = {
      systemId,
      document: createEmptyFormationState(roster),
      selectedFormationId: null,
      dirty: false,
      saved: false,
      savedStateId: null,
      loadAttempted: false,
      loading: false,
      saving: false,
      error: null,
      warning: null,
    }
  }

  async function openModule(
    moduleId: string,
    roster: FormationRoster,
    systemId: string,
  ): Promise<void> {
    ensureModuleState(moduleId, roster, systemId)
    const entry = moduleStates.value[moduleId]
    if (!entry) return
    if (systemId) entry.systemId = systemId
    if (entry.loadAttempted) return
    entry.loadAttempted = true

    if (!online.value || !authStore.user) return

    entry.loading = true
    entry.error = null
    try {
      const result = await get<ApiResource<FormationManagerStateResource | null>>(
        stateUrl(entry.systemId, moduleId),
      )
      if (moduleStates.value[moduleId] !== entry) return
      if (!result.ok) {
        entry.error = firstError(result.errors) ?? 'Could not load saved formation state.'
        entry.saved = false
        return
      }

      const resource = result.data.data
      if (resource === null) {
        entry.saved = false
        return
      }

      const loaded = loadFormationState(roster, resource.content)
      entry.warning = loaded.warning
      if (!entry.dirty) {
        entry.document = loaded.document
      }

      if (loaded.loadable && !entry.dirty) {
        entry.savedStateId = resource.id
        entry.saved = true
      } else {
        entry.savedStateId = null
        entry.saved = false
      }
    } catch (error) {
      if (moduleStates.value[moduleId] !== entry) return
      entry.error = describeRequestError(error, 'Could not load saved formation state.')
      entry.saved = false
    } finally {
      if (moduleStates.value[moduleId] === entry) entry.loading = false
    }
  }

  function updateDocument(
    moduleId: string,
    update: (document: FormationStateDocument) => FormationStateDocument,
  ): void {
    const entry = moduleStates.value[moduleId]
    if (!entry) return
    const next = update(entry.document)
    if (next === entry.document) return
    entry.document = next
    entry.dirty = true
    entry.saved = false
  }

  function addFormation(moduleId: string, roster: FormationRoster, formationId: string): void {
    ensureModuleState(moduleId, roster)
    const effectiveRoster = rosterFor(moduleId) ?? roster
    updateDocument(moduleId, (document) =>
      addFormationToState(document, effectiveRoster, formationId),
    )
  }

  function removeFormation(moduleId: string, formationId: string): void {
    const entry = moduleStates.value[moduleId]
    if (!entry) return
    updateDocument(moduleId, (document) => removeFormationFromState(document, formationId))
    if (entry.selectedFormationId === formationId) entry.selectedFormationId = null
  }

  function setFormationFatigue(
    moduleId: string,
    formationId: string,
    fatigue: FormationFatigue,
  ): void {
    updateDocument(moduleId, (document) =>
      setFormationFatigueInState(document, formationId, fatigue),
    )
  }

  function setFormationPreparedDefense(
    moduleId: string,
    formationId: string,
    preparedDefense: boolean,
  ): void {
    updateDocument(moduleId, (document) =>
      setFormationPreparedDefenseInState(document, formationId, preparedDefense),
    )
  }

  function setFormationMsrBlockedLevel(
    moduleId: string,
    formationId: string,
    msrBlockedLevel: FormationMsrBlockedLevel,
  ): void {
    updateDocument(moduleId, (document) =>
      setFormationMsrBlockedLevelInState(document, formationId, msrBlockedLevel),
    )
  }

  function setFormationDone(moduleId: string, formationId: string, done: boolean): void {
    updateDocument(moduleId, (document) => setFormationDoneInState(document, formationId, done))
  }

  function setSideUnassignedArtilleryPoints(
    moduleId: string,
    sideId: string,
    points: number,
  ): void {
    updateDocument(moduleId, (document) =>
      setSideUnassignedArtilleryPointsInState(document, sideId, points),
    )
  }

  function adjustSideUnassignedArtilleryPoints(
    moduleId: string,
    sideId: string,
    delta: number,
  ): void {
    updateDocument(moduleId, (document) =>
      adjustSideUnassignedArtilleryPointsInState(document, sideId, delta),
    )
  }

  function assignArtilleryPoint(moduleId: string, formationId: string): void {
    updateDocument(moduleId, (document) =>
      assignArtilleryPointToFormation(document, formationId),
    )
  }

  function unassignArtilleryPoint(moduleId: string, formationId: string): void {
    updateDocument(moduleId, (document) =>
      unassignArtilleryPointFromFormation(document, formationId),
    )
  }

  function moveArtilleryPoint(
    moduleId: string,
    fromFormationId: string,
    toFormationId: string,
  ): void {
    updateDocument(moduleId, (document) =>
      moveArtilleryPointBetweenFormations(document, fromFormationId, toFormationId),
    )
  }

  function clearDone(moduleId: string): void {
    updateDocument(moduleId, (document) => clearDoneInState(document))
  }

  function setUnitSteps(
    moduleId: string,
    formationId: string,
    unitId: string,
    steps: number,
    rosterFormation: FormationRosterFormation,
  ): void {
    updateDocument(moduleId, (document) =>
      setFormationUnitStepsInState(document, formationId, unitId, steps, rosterFormation),
    )
  }

  function adjustUnitSteps(
    moduleId: string,
    formationId: string,
    unitId: string,
    delta: number,
    rosterFormation: FormationRosterFormation,
  ): void {
    updateDocument(moduleId, (document) =>
      adjustFormationUnitStepsInState(document, formationId, unitId, delta, rosterFormation),
    )
  }

  function setUnitStatus(
    moduleId: string,
    formationId: string,
    unitId: string,
    status: FormationUnitStatus,
  ): void {
    const context = rosterContextForFormation(moduleId, formationId)
    if (!context) return
    updateDocument(moduleId, (document) =>
      setFormationUnitStatusInState(document, formationId, unitId, status, context.rosterFormation),
    )
  }

  function setIndependentUnitStatus(
    moduleId: string,
    sideId: string,
    unitId: string,
    status: FormationUnitStatus,
  ): void {
    updateDocument(moduleId, (document) =>
      setIndependentUnitStatusInState(document, sideId, unitId, status),
    )
  }

  function setIndependentUnitSteps(
    moduleId: string,
    sideId: string,
    unitId: string,
    steps: number,
    rosterIndependent: FormationRosterIndependent,
  ): void {
    updateDocument(moduleId, (document) =>
      setIndependentUnitStepsInState(document, sideId, unitId, steps, rosterIndependent),
    )
  }

  function adjustIndependentUnitSteps(
    moduleId: string,
    sideId: string,
    unitId: string,
    delta: number,
    rosterIndependent: FormationRosterIndependent,
  ): void {
    updateDocument(moduleId, (document) =>
      adjustIndependentUnitStepsInState(document, sideId, unitId, delta, rosterIndependent),
    )
  }

  function assignIndependentUnit(
    moduleId: string,
    sideId: string,
    unitId: string,
    formationId: string,
  ): void {
    const rosterSide = rosterFor(moduleId)?.sides.find((side) => side.id === sideId)
    const rosterIndependent = rosterSide?.independents.find((unit) => unit.id === unitId)
    if (!rosterIndependent) return
    updateDocument(moduleId, (document) =>
      assignIndependentUnitToFormation(document, sideId, unitId, formationId, rosterIndependent),
    )
  }

  function unassignIndependentUnit(moduleId: string, sideId: string, unitId: string): void {
    const rosterSide = rosterFor(moduleId)?.sides.find((side) => side.id === sideId)
    const rosterIndependent = rosterSide?.independents.find((unit) => unit.id === unitId)
    if (!rosterIndependent) return
    updateDocument(moduleId, (document) => {
      const side = document.sides.find((entry) => entry.id === sideId)
      const independent = side?.independents.find((entry) => entry.unitId === unitId)
      if (independent?.status === 'in_play' && rosterIndependent.supportOnly) return document
      return unassignIndependentUnitInState(document, sideId, unitId, rosterIndependent)
    })
  }

  function setFormationSupport(
    moduleId: string,
    formationId: string,
    unitIds: string[],
  ): void {
    const context = rosterContextForFormation(moduleId, formationId)
    if (!context) return
    updateDocument(moduleId, (document) =>
      setFormationSupportUnitIdsInState(document, formationId, unitIds, context.rosterSide),
    )
  }

  function toggleFormationSupport(
    moduleId: string,
    formationId: string,
    unitId: string,
  ): void {
    const context = rosterContextForFormation(moduleId, formationId)
    if (!context) return
    updateDocument(moduleId, (document) =>
      toggleFormationSupportUnitInState(document, formationId, unitId, context.rosterSide),
    )
  }

  function clearFormationSupport(moduleId: string, formationId: string): void {
    const context = rosterContextForFormation(moduleId, formationId)
    if (!context) return
    updateDocument(moduleId, (document) =>
      clearFormationSupportInState(document, formationId, context.rosterSide),
    )
  }

  function createFolder(moduleId: string, sideId: string, name: string): void {
    updateDocument(moduleId, (document) => createFormationFolder(document, sideId, name))
  }

  function renameFolder(
    moduleId: string,
    sideId: string,
    folderName: string,
    newName: string,
  ): void {
    updateDocument(moduleId, (document) =>
      renameFormationFolder(document, sideId, folderName, newName),
    )
  }

  function deleteFolder(moduleId: string, sideId: string, folderName: string): void {
    updateDocument(moduleId, (document) =>
      deleteFormationFolder(document, sideId, folderName),
    )
  }

  function setFormationFolder(
    moduleId: string,
    formationId: string,
    folder: string | null,
  ): void {
    updateDocument(moduleId, (document) =>
      setFormationFolderInState(document, formationId, folder),
    )
  }

  function selectFormation(moduleId: string, formationId: string): void {
    const entry = moduleStates.value[moduleId]
    if (!entry) return
    if (entry.selectedFormationId === formationId) {
      entry.selectedFormationId = null
      return
    }
    if (!findFormationState(entry.document, formationId)) return
    entry.selectedFormationId = formationId
  }

  function clearSelectedFormation(moduleId: string): void {
    const entry = moduleStates.value[moduleId]
    if (entry) entry.selectedFormationId = null
  }

  async function saveModule(moduleId: string, roster?: FormationRoster): Promise<boolean> {
    const entry = moduleStates.value[moduleId]
    if (!entry || entry.saving || entry.loading) return false
    if (!online.value || !authStore.user) return false

    entry.saving = true
    entry.error = null
    const savedContent = serializeFormationState(entry.document)
    const savedName = entry.document.roster.name || roster?.name || ''
    const body = roster ? { name: savedName, content: savedContent } : { content: savedContent }

    try {
      const result = await put<ApiResource<FormationManagerStateResource>, typeof body>(
        stateUrl(entry.systemId, moduleId),
        body,
      )
      if (moduleStates.value[moduleId] !== entry) return false
      if (!result.ok) {
        entry.error = firstError(result.errors) ?? 'Could not save formation state.'
        entry.saved = false
        return false
      }

      const unchanged =
        JSON.stringify(serializeFormationState(entry.document)) === JSON.stringify(savedContent)
      entry.savedStateId = result.data.data.id
      entry.dirty = !unchanged
      entry.saved = unchanged
      return true
    } catch (error) {
      if (moduleStates.value[moduleId] !== entry) return false
      entry.error = describeRequestError(error, 'Could not save formation state.')
      entry.saved = false
      return false
    } finally {
      if (moduleStates.value[moduleId] === entry) entry.saving = false
    }
  }

  function statusFor(moduleId: string): FormationManagerSaveStatus {
    const entry = moduleStates.value[moduleId]
    if (!entry) return 'unsaved'
    if (entry.saving) return 'saving'
    if (entry.error) return 'error'
    if (entry.saved && !entry.dirty) return 'saved'
    return 'unsaved'
  }

  function saveDisabledReason(moduleId: string): string | null {
    if (!online.value) return 'Offline: saving is disabled until you reconnect.'
    if (!authStore.user) return 'Signed out: sign in to save your state.'
    const entry = moduleStates.value[moduleId]
    if (entry?.saving) return 'Saving state…'
    if (entry?.loading) return 'Loading saved state…'
    return null
  }

  function clearWarning(moduleId: string): void {
    const entry = moduleStates.value[moduleId]
    if (entry) entry.warning = null
  }

  function clearModule(moduleId: string): void {
    delete moduleStates.value[moduleId]
    delete rosters.value[moduleId]
  }

  function clearAll(): void {
    moduleStates.value = {}
    rosters.value = {}
  }

  return {
    moduleStates,
    rosterFor,
    getModuleState,
    documentFor,
    selectedFormationIdFor,
    ensureModuleState,
    openModule,
    saveModule,
    updateDocument,
    addFormation,
    removeFormation,
    setFormationFatigue,
    setFormationPreparedDefense,
    setFormationMsrBlockedLevel,
    setFormationDone,
    setSideUnassignedArtilleryPoints,
    adjustSideUnassignedArtilleryPoints,
    assignArtilleryPoint,
    unassignArtilleryPoint,
    moveArtilleryPoint,
    clearDone,
    setUnitSteps,
    adjustUnitSteps,
    setUnitStatus,
    setIndependentUnitStatus,
    setIndependentUnitSteps,
    adjustIndependentUnitSteps,
    assignIndependentUnit,
    unassignIndependentUnit,
    setFormationSupport,
    toggleFormationSupport,
    clearFormationSupport,
    createFolder,
    renameFolder,
    deleteFolder,
    setFormationFolder,
    selectFormation,
    clearSelectedFormation,
    statusFor,
    saveDisabledReason,
    clearWarning,
    clearModule,
    clearAll,
  }
})
