import { defineStore } from 'pinia'
import { ref } from 'vue'

import { buildToKillAttackerFromUnit } from '@/tools/tank/lib/toKill'
import type { AslAmmo, AslReferenceTypeFilter, AslUnit, AslVehicle } from '@/tools/tank/types'

/** Tank Tool top-level views. */
export type TankToolView = 'reference' | 'calculator'

/** Reference browser list filter. */
export type TankReferenceTypeFilter = AslReferenceTypeFilter

/** Ammunition choices shared by the calculator. */
export type TankAmmo = AslAmmo

/** Reference tab filters and selected unit. */
export interface TankReferenceState {
  searchQuery: string
  typeFilter: TankReferenceTypeFilter
  nation: string | null
  selectedUnitId: string | null
}

/** Session-only given-hit To Kill calculator state. */
export interface TankCalculatorState {
  attackerId: string | null
  targetId: string | null
  range: number
  ammo: TankAmmo
  hullDown: boolean
}

function createReferenceState(): TankReferenceState {
  return {
    searchQuery: '',
    typeFilter: null,
    nation: null,
    selectedUnitId: null,
  }
}

function createCalculatorState(): TankCalculatorState {
  return {
    attackerId: null,
    targetId: null,
    range: 6,
    ammo: 'AP',
    hullDown: false,
  }
}

/**
 * Session-only UI state for the Tank Tool. Closing the tool keeps this state
 * so reopening resumes the same view and selections; System changes and exits
 * call `reset()`. Nothing is persisted to localStorage, IndexedDB, or the API.
 */
export const useTankToolStore = defineStore('tankTool', () => {
  const activeView = ref<TankToolView>('reference')
  const reference = ref<TankReferenceState>(createReferenceState())
  const calculator = ref<TankCalculatorState>(createCalculatorState())

  function setActiveView(view: TankToolView): void {
    activeView.value = view
  }

  function toggleCalculator(): void {
    activeView.value = activeView.value === 'calculator' ? 'reference' : 'calculator'
  }

  /** Select an attacker (or clear it) and derive its default ammo. */
  function setCalculatorAttacker(unit: AslUnit | null): void {
    const calc = calculator.value
    if (!unit) {
      calc.attackerId = null
      return
    }
    calc.attackerId = unit.id
    calc.ammo = buildToKillAttackerFromUnit(unit).ammo
  }

  /** Select a target vehicle (or clear it). */
  function setCalculatorTarget(unit: AslVehicle | null): void {
    calculator.value.targetId = unit ? unit.id : null
  }

  /** Select a Reference unit (or clear the selection) without changing filters. */
  function setReferenceSelectedUnit(unitId: string | null): void {
    reference.value.selectedUnitId = unitId
  }

  /**
   * Open Reference on a Super Search target unit, clearing in-tool search and
   * filters so the selected unit is revealed without stale narrowing.
   */
  function setTargetUnit(unitId: string | null): void {
    if (unitId === null) {
      setReferenceSelectedUnit(null)
      return
    }
    activeView.value = 'reference'
    reference.value.searchQuery = ''
    reference.value.typeFilter = null
    reference.value.nation = null
    setReferenceSelectedUnit(unitId)
  }

  function reset(): void {
    activeView.value = 'reference'
    reference.value = createReferenceState()
    calculator.value = createCalculatorState()
  }

  return {
    activeView,
    reference,
    calculator,
    setActiveView,
    toggleCalculator,
    setCalculatorAttacker,
    setCalculatorTarget,
    setReferenceSelectedUnit,
    setTargetUnit,
    reset,
  }
})
