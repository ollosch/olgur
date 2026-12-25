import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  addFormationToState,
  createEmptyFormationState,
  findFormationState,
  removeFormationFromState,
} from '@/lib/formationState'
import type { FormationRoster, FormationStateDocument } from '@/types/formation'

export interface FormationManagerModuleState {
  document: FormationStateDocument
  selectedFormationId: string | null
}

/**
 * In-memory Formation Manager working state, scoped by Module id. The store is
 * intentionally not device-persisted in this cut; closing/reopening the panel
 * keeps state and System exit clears it.
 */
export const useFormationManagerStore = defineStore('formationManager', () => {
  const moduleStates = ref<Record<string, FormationManagerModuleState>>({})

  function getModuleState(moduleId: string): FormationManagerModuleState | null {
    return moduleStates.value[moduleId] ?? null
  }

  function documentFor(moduleId: string): FormationStateDocument | null {
    return moduleStates.value[moduleId]?.document ?? null
  }

  function selectedFormationIdFor(moduleId: string): string | null {
    return moduleStates.value[moduleId]?.selectedFormationId ?? null
  }

  function ensureModuleState(moduleId: string, roster: FormationRoster): void {
    if (moduleStates.value[moduleId]) return
    moduleStates.value[moduleId] = {
      document: createEmptyFormationState(roster),
      selectedFormationId: null,
    }
  }

  function addFormation(moduleId: string, roster: FormationRoster, formationId: string): void {
    ensureModuleState(moduleId, roster)
    const entry = moduleStates.value[moduleId]!
    entry.document = addFormationToState(entry.document, roster, formationId)
  }

  function removeFormation(moduleId: string, formationId: string): void {
    const entry = moduleStates.value[moduleId]
    if (!entry) return
    entry.document = removeFormationFromState(entry.document, formationId)
    if (entry.selectedFormationId === formationId) entry.selectedFormationId = null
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

  function clearModule(moduleId: string): void {
    delete moduleStates.value[moduleId]
  }

  function clearAll(): void {
    moduleStates.value = {}
  }

  return {
    moduleStates,
    getModuleState,
    documentFor,
    selectedFormationIdFor,
    ensureModuleState,
    addFormation,
    removeFormation,
    selectFormation,
    clearSelectedFormation,
    clearModule,
    clearAll,
  }
})
