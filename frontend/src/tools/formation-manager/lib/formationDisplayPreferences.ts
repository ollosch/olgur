import { loadString, saveItem } from '@/lib/storage'

/**
 * Device-local display visibility preferences for the Formation Manager. This
 * is UI preference only and intentionally lives outside Formation state
 * documents.
 */
export const FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY =
  'settings.formationManager.displayPreferences'

export interface FormationDisplayPreferences {
  fatigue: boolean
  artillery: boolean
  msr: boolean
  preparedDefense: boolean
  done: boolean
}

export type FormationDisplayPreferenceKey = keyof FormationDisplayPreferences

const DISPLAY_PREFERENCE_KEYS: FormationDisplayPreferenceKey[] = [
  'fatigue',
  'artillery',
  'msr',
  'preparedDefense',
  'done',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function defaultFormationDisplayPreferences(): FormationDisplayPreferences {
  return {
    fatigue: true,
    artillery: true,
    msr: true,
    preparedDefense: true,
    done: true,
  }
}

export function normalizeFormationDisplayPreferences(
  value: unknown,
): FormationDisplayPreferences {
  const preferences = defaultFormationDisplayPreferences()
  if (!isRecord(value)) return preferences
  for (const key of DISPLAY_PREFERENCE_KEYS) {
    const stored = value[key]
    if (typeof stored === 'boolean') preferences[key] = stored
  }
  return preferences
}

export function parseFormationDisplayPreferences(
  raw: string | null,
): FormationDisplayPreferences {
  if (!raw) return defaultFormationDisplayPreferences()
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return defaultFormationDisplayPreferences()
  }
  return normalizeFormationDisplayPreferences(parsed)
}

export function loadFormationDisplayPreferences(): FormationDisplayPreferences {
  return parseFormationDisplayPreferences(
    loadString(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY, ''),
  )
}

export function saveFormationDisplayPreferences(
  preferences: FormationDisplayPreferences,
): void {
  saveItem(
    FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY,
    JSON.stringify(normalizeFormationDisplayPreferences(preferences)),
  )
}

export function toggleFormationDisplayPreference(
  preferences: FormationDisplayPreferences,
  key: FormationDisplayPreferenceKey,
): FormationDisplayPreferences {
  return { ...preferences, [key]: !preferences[key] }
}
