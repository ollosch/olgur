import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue-sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/http')>()
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { ...actual, request: contentSource.request }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('./helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

import {
  FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY,
  loadFormationDisplayPreferences,
  saveFormationDisplayPreferences,
  toggleFormationDisplayPreference,
} from '@/tools/formation-manager/lib/formationDisplayPreferences'
import {
  addFormationToState,
  createEmptyFormationState,
  deriveDeadPoolForSide,
} from '@/tools/formation-manager/lib/formationState'
import { useAuthStore } from '@/stores/auth'
import { useFormationManagerStore } from '@/tools/formation-manager/store/formationManager'
import { useOnline } from '@/composables/useOnline'
import { contentSource } from './helpers/fakeContentSource'
import { makeFormationRoster, makeFormationRosterWithSupportRules } from './helpers/formationFixtures'
import type { FormationRoster, FormationStateDocument } from '@/tools/formation-manager/types'

function login(): void {
  useAuthStore().user = {
    id: 'user1',
    name: 'Test User',
    email: 'test@example.com',
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function stateUrl(moduleId = 'mod1', systemId = 'sys1'): string {
  return `/systems/${systemId}/modules/${moduleId}/formation-manager-state`
}

function stateResource(content: FormationStateDocument, id = 'state1') {
  return {
    id,
    name: 'Arracourt',
    content,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

describe('formation manager store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('initializes independent module working state from a roster and seeds formations in memory', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    store.ensureModuleState('mod1', roster)
    store.addFormation('mod1', roster, 'cca-4-arm-bde')

    const state = store.documentFor('mod1')
    expect(state?.version).toBe(3)
    expect(state?.sides[0]?.formations.map((formation) => formation.formationId)).toEqual([
      'cca-4-arm-bde',
    ])
    expect(state?.sides[0]?.formations[0]?.units.map((unit) => [unit.unitId, unit.steps])).toEqual([
      ['10-arm-inf-bn', 4],
      ['37-arm-bn', 3],
    ])
  })

  it('selects and clears a formation, and removes it from state', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    store.addFormation('mod1', roster, 'cca-4-arm-bde')

    store.selectFormation('mod1', 'missing')
    expect(store.selectedFormationIdFor('mod1')).toBeNull()

    store.selectFormation('mod1', 'cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod1')).toBe('cca-4-arm-bde')
    store.selectFormation('mod1', 'cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod1')).toBeNull()

    store.selectFormation('mod1', 'cca-4-arm-bde')
    store.removeFormation('mod1', 'cca-4-arm-bde')

    expect(store.selectedFormationIdFor('mod1')).toBeNull()
    expect(store.documentFor('mod1')?.sides[0]?.formations).toEqual([])
    expect(store.documentFor('mod1')?.sides[0]?.independents).toHaveLength(1)
  })

  it('scopes working state and selection separately by module id', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod2', roster, '11-pz-div')
    store.selectFormation('mod1', 'cca-4-arm-bde')

    expect(store.documentFor('mod1')?.sides[0]?.formations.map((f) => f.formationId)).toEqual([
      'cca-4-arm-bde',
    ])
    expect(store.documentFor('mod2')?.sides[1]?.formations.map((f) => f.formationId)).toEqual([
      '11-pz-div',
    ])
    expect(store.selectedFormationIdFor('mod1')).toBe('cca-4-arm-bde')
    expect(store.selectedFormationIdFor('mod2')).toBeNull()

    store.clearModule('mod1')
    expect(store.documentFor('mod1')).toBeNull()
    expect(store.documentFor('mod2')?.sides[1]?.formations).toHaveLength(1)

    store.clearAll()
    expect(store.documentFor('mod2')).toBeNull()
  })
})

describe('formation manager persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('loads saved state when the panel opens for the active module', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const saved = addFormationToState(createEmptyFormationState(roster), roster, 'cca-4-arm-bde')
    saved.sides[0]!.formations[0]!.fatigue = 'fresh'
    saved.sides[0]!.formations[0]!.preparedDefense = true
    saved.sides[0]!.formations[0]!.done = true
    saved.sides[0]!.formations[0]!.msrBlockedLevel = 2
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(saved) },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(contentSource.getReads(stateUrl())).toBe(1)
    expect(store.documentFor('mod1')).toEqual(saved)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
    expect(store.saveDisabledReason('mod1')).toBeNull()
  })

  it('starts empty without claiming saved when no saved state exists', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })

    await store.openModule('mod1', roster, 'sys1')

    expect(store.documentFor('mod1')).toEqual(createEmptyFormationState(roster))
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('unsaved')
  })

  it('saves the current document, marks it saved, and clears dirty', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')

    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.statusFor('mod1')).toBe('unsaved')

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-created') },
    })

    const result = await store.saveModule('mod1', roster)

    expect(result).toBe(true)
    const writes = contentSource.writes('put')
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({
      method: 'put',
      url: stateUrl(),
      body: {
        name: 'Arracourt',
        content: store.documentFor('mod1'),
      },
    })
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.getModuleState('mod1')?.saved).toBe(true)
    expect(store.getModuleState('mod1')?.savedStateId).toBe('state-created')
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('preserves working state and dirty state when saving fails', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    const working = store.documentFor('mod1')!
    contentSource.respondTo('put', stateUrl(), new Error('Server unavailable'))

    const result = await store.saveModule('mod1', roster)

    expect(result).toBe(false)
    expect(store.documentFor('mod1')).toEqual(working)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('error')
    expect(store.getModuleState('mod1')?.error).toContain('Server unavailable')
  })

  it('reports server validation errors on save without discarding state', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: false,
      errors: { content: ['The content field must be an object.'] },
    })

    expect(await store.saveModule('mod1', roster)).toBe(false)
    expect(store.getModuleState('mod1')?.error).toBe('The content field must be an object.')
    expect(store.documentFor('mod1')?.sides[0]?.formations).toHaveLength(1)
  })

  it('skips load and disables save when offline', async () => {
    login()
    useOnline().online.value = false
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    await store.openModule('mod1', roster, 'sys1')

    expect(contentSource.getReads(stateUrl())).toBe(0)
    expect(store.documentFor('mod1')).toEqual(createEmptyFormationState(roster))
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.saveDisabledReason('mod1')).toContain('Offline')
    expect(await store.saveModule('mod1', roster)).toBe(false)
    expect(contentSource.writes('put')).toHaveLength(0)
    expect(store.documentFor('mod1')).toEqual(createEmptyFormationState(roster))
  })

  it('skips load and disables save when signed out', async () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()

    await store.openModule('mod1', roster, 'sys1')

    expect(contentSource.getReads(stateUrl())).toBe(0)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.saveDisabledReason('mod1')).toContain('Signed out')
    expect(await store.saveModule('mod1', roster)).toBe(false)
    expect(contentSource.writes('put')).toHaveLength(0)
  })

  it('keeps a load failure usable without claiming saved', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { type: 'network' })

    await store.openModule('mod1', roster, 'sys1')

    expect(store.statusFor('mod1')).toBe('error')
    expect(store.getModuleState('mod1')?.error).toContain('Could not load saved formation state')
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.documentFor('mod1')).toEqual(createEmptyFormationState(roster))

    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    expect(store.documentFor('mod1')?.sides[0]?.formations).toHaveLength(1)
  })

  it('scopes working and saved state separately per module', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const moduleOne = addFormationToState(
      createEmptyFormationState(roster),
      roster,
      'cca-4-arm-bde',
    )
    contentSource.respondTo('get', stateUrl('mod1'), {
      ok: true,
      data: { data: stateResource(moduleOne, 'state-mod1') },
    })
    contentSource.respondTo('get', stateUrl('mod2'), { ok: true, data: { data: null } })

    await store.openModule('mod1', roster, 'sys1')
    await store.openModule('mod2', roster, 'sys1')
    expect(store.statusFor('mod1')).toBe('saved')
    expect(store.statusFor('mod2')).toBe('unsaved')

    store.addFormation('mod2', roster, '11-pz-div')
    expect(store.documentFor('mod1')).toEqual(moduleOne)
    expect(store.documentFor('mod2')?.sides[1]?.formations).toHaveLength(1)
    expect(store.getModuleState('mod1')?.savedStateId).toBe('state-mod1')
    expect(store.getModuleState('mod2')?.savedStateId).toBeNull()

    contentSource.respondTo('put', stateUrl('mod2'), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod2')!, 'state-mod2') },
    })
    await store.saveModule('mod2', roster)

    expect(store.getModuleState('mod1')?.savedStateId).toBe('state-mod1')
    expect(store.statusFor('mod1')).toBe('saved')
    expect(store.getModuleState('mod2')?.savedStateId).toBe('state-mod2')
    expect(store.statusFor('mod2')).toBe('saved')
  })

  it('keeps a skipped-entry warning until dismissed and does not reload on reopen', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'ghost-side',
              unassignedArtilleryPoints: 0,
              folders: [],
              formations: [],
              independents: [],
            },
          ],
        }),
      },
    })

    await store.openModule('mod1', roster, 'sys1')
    expect(store.getModuleState('mod1')?.warning).toContain('ghost-side')
    expect(store.statusFor('mod1')).toBe('saved')

    await store.openModule('mod1', roster, 'sys1')
    expect(contentSource.getReads(stateUrl())).toBe(1)
    expect(store.getModuleState('mod1')?.warning).toContain('ghost-side')

    store.clearWarning('mod1')
    expect(store.getModuleState('mod1')?.warning).toBeNull()
    await store.openModule('mod1', roster, 'sys1')
    expect(store.getModuleState('mod1')?.warning).toBeNull()
  })

  it('disables save while loading and while a save request is in flight', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const deferred = contentSource.deferGet(stateUrl())

    const opening = store.openModule('mod1', roster, 'sys1')
    expect(store.getModuleState('mod1')?.loading).toBe(true)
    expect(store.saveDisabledReason('mod1')).toContain('Loading')
    expect(await store.saveModule('mod1', roster)).toBe(false)

    deferred.resolve(0, { ok: true, data: { data: null } })
    await opening
    expect(store.saveDisabledReason('mod1')).toBeNull()

    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    let resolveSave!: (value: unknown) => void
    const savePromise = new Promise<unknown>((resolve) => {
      resolveSave = resolve
    })
    const api = contentSource.api() as { put: ReturnType<typeof vi.fn> }
    api.put.mockImplementationOnce(() => savePromise)

    const saving = store.saveModule('mod1', roster)
    expect(store.getModuleState('mod1')?.saving).toBe(true)
    expect(store.statusFor('mod1')).toBe('saving')
    expect(store.saveDisabledReason('mod1')).toContain('Saving')
    expect(await store.saveModule('mod1', roster)).toBe(false)

    resolveSave({
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-saved') },
    })
    expect(await saving).toBe(true)
    expect(store.statusFor('mod1')).toBe('saved')
    expect(store.saveDisabledReason('mod1')).toBeNull()
  })

  it('clears all module working state on System exit', () => {
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    store.addFormation('mod1', roster, 'cca-4-arm-bde')

    store.clearAll()

    expect(store.getModuleState('mod1')).toBeNull()
    expect(store.documentFor('mod1')).toBeNull()
  })
})

describe('formation manager marker persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  function formationOf(store: ReturnType<typeof useFormationManagerStore>, formationId = 'cca-4-arm-bde') {
    return (
      store
        .documentFor('mod1')
        ?.sides.flatMap((side) => side.formations)
        .find((formation) => formation.formationId === formationId) ?? null
    )
  }

  it('marks marker edits dirty and unsaved and clears dirty after saving them', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.setFormationFatigue('mod1', 'cca-4-arm-bde', 'fresh')
    expect(formationOf(store)?.fatigue).toBe('fresh')
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.setFormationPreparedDefense('mod1', 'cca-4-arm-bde', true)
    store.setFormationMsrBlockedLevel('mod1', 'cca-4-arm-bde', 2)
    store.setFormationDone('mod1', 'cca-4-arm-bde', true)
    store.setSideUnassignedArtilleryPoints('mod1', 'allies', 5)
    for (let index = 0; index < 5; index++) {
      store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    }
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 1)

    expect(formationOf(store)).toMatchObject({
      fatigue: 'fresh',
      preparedDefense: true,
      msrBlockedLevel: 2,
      done: true,
      assignedArtilleryPoints: 5,
    })
    expect(store.documentFor('mod1')?.sides[0]?.unassignedArtilleryPoints).toBe(1)

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const savedWrite = contentSource.writes('put')[1]!
    expect(savedWrite.body).toMatchObject({ name: 'Arracourt' })
    const savedDocument = (savedWrite.body as { content: FormationStateDocument }).content
    expect(savedDocument.version).toBe(3)
    expect(savedDocument.sides[0]?.unassignedArtilleryPoints).toBe(1)
    expect(savedDocument.sides[0]?.formations[0]).toMatchObject({
      formationId: 'cca-4-arm-bde',
      fatigue: 'fresh',
      preparedDefense: true,
      msrBlockedLevel: 2,
      done: true,
      assignedArtilleryPoints: 5,
    })
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('marks Clear Done as an unsaved change and clears every Done flag', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '11-pz-div')
    store.setFormationDone('mod1', 'cca-4-arm-bde', true)
    store.setFormationDone('mod1', '11-pz-div', true)
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.clearDone('mod1')

    expect(formationOf(store, 'cca-4-arm-bde')?.done).toBe(false)
    expect(formationOf(store, '11-pz-div')?.done).toBe(false)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.statusFor('mod1')).toBe('unsaved')
  })

  it('round-trips formation markers through Save and reload', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setFormationFatigue('mod1', 'cca-4-arm-bde', 4)
    store.setFormationPreparedDefense('mod1', 'cca-4-arm-bde', true)
    store.setFormationMsrBlockedLevel('mod1', 'cca-4-arm-bde', 1)
    store.setFormationDone('mod1', 'cca-4-arm-bde', true)
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 3)
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedWrite = contentSource.writes('put')[0]!
    const savedContent = (savedWrite.body as { content: FormationStateDocument }).content

    setActivePinia(createPinia())
    login()
    const reloadedStore = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloadedStore.openModule('mod1', roster, 'sys1')

    expect(formationOf(reloadedStore)).toMatchObject({
      fatigue: 4,
      preparedDefense: true,
      msrBlockedLevel: 1,
      done: true,
      assignedArtilleryPoints: 2,
    })
    expect(reloadedStore.documentFor('mod1')?.sides[0]?.unassignedArtilleryPoints).toBe(1)
    expect(reloadedStore.statusFor('mod1')).toBe('saved')
  })

  it('fills marker defaults when loading partial saved state', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource(
          {
            version: 3,
            roster,
            sides: [
              {
                id: 'allies',
                formations: [{ formationId: 'cca-4-arm-bde' }],
              },
            ],
          } as unknown as FormationStateDocument,
        ),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(formationOf(store)).toMatchObject({
      formationId: 'cca-4-arm-bde',
      fatigue: 0,
      preparedDefense: false,
      msrBlockedLevel: 0,
      done: false,
      assignedArtilleryPoints: 0,
      supportUnitIds: [],
    })
    expect(store.statusFor('mod1')).toBe('saved')
  })
})

describe('formation manager artillery pool persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  function sideOf(store: ReturnType<typeof useFormationManagerStore>, sideId = 'allies') {
    return store.documentFor('mod1')?.sides.find((side) => side.id === sideId) ?? null
  }

  function formationOf(
    store: ReturnType<typeof useFormationManagerStore>,
    formationId = 'cca-4-arm-bde',
  ) {
    return (
      store
        .documentFor('mod1')
        ?.sides.flatMap((side) => side.formations)
        .find((formation) => formation.formationId === formationId) ?? null
    )
  }

  it('marks pool and reassignment edits dirty and clears dirty after saving them', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 3)
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(3)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(1)
    expect(formationOf(store)?.assignedArtilleryPoints).toBe(2)
    store.unassignArtilleryPoint('mod1', 'cca-4-arm-bde')
    expect(formationOf(store, 'cca-4-arm-bde')?.assignedArtilleryPoints).toBe(1)
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(2)
    store.assignArtilleryPoint('mod1', '35-inf-div')
    expect(formationOf(store, '35-inf-div')?.assignedArtilleryPoints).toBe(1)
    store.unassignArtilleryPoint('mod1', '35-inf-div')
    expect(formationOf(store, '35-inf-div')?.assignedArtilleryPoints).toBe(0)
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(2)
    store.assignArtilleryPoint('mod1', '35-inf-div')

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const writes = contentSource.writes('put')
    const savedDocument = (writes[writes.length - 1]!.body as { content: FormationStateDocument })
      .content
    expect(savedDocument.sides[0]?.unassignedArtilleryPoints).toBe(1)
    expect(savedDocument.sides[0]?.formations).toMatchObject([
      { formationId: 'cca-4-arm-bde', assignedArtilleryPoints: 1 },
      { formationId: '35-inf-div', assignedArtilleryPoints: 1 },
    ])
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('does not mark state dirty for no-op artillery edits', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedDocument = store.documentFor('mod1')

    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', -1)
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 0)
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', Number.NaN)
    store.adjustSideUnassignedArtilleryPoints('mod1', 'missing', 1)
    store.setSideUnassignedArtilleryPoints('mod1', 'allies', 0)
    store.setSideUnassignedArtilleryPoints('mod1', 'allies', -3)
    store.setSideUnassignedArtilleryPoints('mod1', 'missing', 2)
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.unassignArtilleryPoint('mod1', 'cca-4-arm-bde')

    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('round-trips side pool and formation artillery counts through Save and reload', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 5)
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', '35-inf-div')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedContent = (
      contentSource.writes('put')[0]!.body as { content: FormationStateDocument }
    ).content

    setActivePinia(createPinia())
    login()
    const reloadedStore = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloadedStore.openModule('mod1', roster, 'sys1')

    expect(sideOf(reloadedStore)?.unassignedArtilleryPoints).toBe(2)
    expect(formationOf(reloadedStore, 'cca-4-arm-bde')?.assignedArtilleryPoints).toBe(2)
    expect(formationOf(reloadedStore, '35-inf-div')?.assignedArtilleryPoints).toBe(1)
    expect(reloadedStore.getModuleState('mod1')?.warning).toBeNull()
    expect(reloadedStore.statusFor('mod1')).toBe('saved')
  })

  it('defaults a missing side pool to zero and preserves saved assigned formation artillery without enforcing conservation', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'allies',
              formations: [{ formationId: 'cca-4-arm-bde', assignedArtilleryPoints: 4 }],
            },
          ],
        } as unknown as FormationStateDocument),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(0)
    expect(formationOf(store)?.assignedArtilleryPoints).toBe(4)
    expect(store.getModuleState('mod1')?.warning).toBeNull()
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('assigns artillery beyond the old five-point cap through the store', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    store.setSideUnassignedArtilleryPoints('mod1', 'allies', 7)
    for (let index = 0; index < 7; index++) {
      store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    }

    expect(formationOf(store, 'cca-4-arm-bde')?.assignedArtilleryPoints).toBe(7)
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(0)

    store.unassignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', '35-inf-div')

    expect(formationOf(store, 'cca-4-arm-bde')?.assignedArtilleryPoints).toBe(6)
    expect(formationOf(store, '35-inf-div')?.assignedArtilleryPoints).toBe(1)
    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(0)
  })

  it('returns only removed formation assigned artillery to the side pool and marks the state unsaved', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    store.adjustSideUnassignedArtilleryPoints('mod1', 'allies', 3)
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', 'cca-4-arm-bde')
    store.assignArtilleryPoint('mod1', '35-inf-div')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)

    store.removeFormation('mod1', 'cca-4-arm-bde')

    expect(sideOf(store)?.unassignedArtilleryPoints).toBe(2)
    expect(formationOf(store, 'cca-4-arm-bde')).toBeNull()
    expect(formationOf(store, '35-inf-div')?.assignedArtilleryPoints).toBe(1)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.statusFor('mod1')).toBe('unsaved')
  })
})

describe('formation manager unit step and Support persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  function formationOf(store: ReturnType<typeof useFormationManagerStore>) {
    return (
      store
        .documentFor('mod1')
        ?.sides.flatMap((side) => side.formations)
        .find((formation) => formation.formationId === 'cca-4-arm-bde') ?? null
    )
  }

  it('marks unit step and Support edits dirty and unsaved and clears dirty after saving them', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.setUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 2, rosterFormation)
    expect(formationOf(store)?.units[0]?.steps).toBe(2)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '37-arm-bn')
    expect(formationOf(store)?.supportUnitIds).toEqual(['37-arm-bn'])

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const writes = contentSource.writes('put')
    const savedWrite = writes[writes.length - 1]!
    const savedDocument = (savedWrite.body as { content: FormationStateDocument }).content
    expect(savedDocument.sides[0]?.formations[0]).toMatchObject({
      supportUnitIds: ['37-arm-bn'],
      units: [
        { unitId: '10-arm-inf-bn', status: 'in_play', steps: 2 },
        { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
      ],
    })
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')

    store.adjustUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 1, rosterFormation)
    expect(formationOf(store)?.units[0]?.steps).toBe(3)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)

    store.clearFormationSupport('mod1', 'cca-4-arm-bde')
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    store.setFormationSupport('mod1', 'cca-4-arm-bde', ['37-arm-bn'])
    expect(formationOf(store)?.supportUnitIds).toEqual(['37-arm-bn'])
    store.clearFormationSupport('mod1', 'cca-4-arm-bde')
    expect(formationOf(store)?.supportUnitIds).toEqual([])
  })

  it('does not mark state dirty for no-op unit step edits', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedDocument = store.documentFor('mod1')

    store.setUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 99, rosterFormation)
    store.adjustUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 1, rosterFormation)
    store.setFormationSupport('mod1', 'cca-4-arm-bde', ['ghost'])

    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('round-trips unit steps and Support through Save and reload', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 1, rosterFormation)
    store.setUnitSteps('mod1', 'cca-4-arm-bde', '37-arm-bn', 0, rosterFormation)
    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '37-arm-bn')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedWrite = contentSource.writes('put')[0]!
    const savedContent = (savedWrite.body as { content: FormationStateDocument }).content

    setActivePinia(createPinia())
    login()
    const reloadedStore = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloadedStore.openModule('mod1', roster, 'sys1')

    expect(formationOf(reloadedStore)).toMatchObject({
      supportUnitIds: ['37-arm-bn'],
      units: [
        { unitId: '10-arm-inf-bn', status: 'in_play', steps: 1 },
        { unitId: '37-arm-bn', status: 'in_play', steps: 0 },
      ],
    })
    expect(reloadedStore.getModuleState('mod1')?.warning).toBeNull()
    expect(reloadedStore.statusFor('mod1')).toBe('saved')
  })

  it('skips unknown unit and Support references on load with a visible warning', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'allies',
              formations: [
                {
                  formationId: 'cca-4-arm-bde',
                  supportUnitIds: ['37-arm-bn', 'ghost-support'],
                  units: [
                    { unitId: '10-arm-inf-bn', status: 'in_play', steps: 3 },
                    { unitId: 'ghost-unit', status: 'in_play', steps: 1 },
                  ],
                },
              ],
              independents: [],
            },
          ],
        } as unknown as FormationStateDocument),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(formationOf(store)?.supportUnitIds).toEqual(['37-arm-bn'])
    expect(formationOf(store)?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'in_play', steps: 3 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])
    expect(store.getModuleState('mod1')?.warning).toContain('ghost-support')
    expect(store.getModuleState('mod1')?.warning).toContain('ghost-unit')
    expect(store.statusFor('mod1')).toBe('saved')
  })
})

describe('formation manager waiting unit persistence', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  function formationOf(
    store: ReturnType<typeof useFormationManagerStore>,
    formationId = 'cca-4-arm-bde',
  ) {
    return (
      store
        .documentFor('mod1')
        ?.sides.flatMap((side) => side.formations)
        .find((formation) => formation.formationId === formationId) ?? null
    )
  }

  function independentOf(
    store: ReturnType<typeof useFormationManagerStore>,
    sideId = 'allies',
    unitId = sideId === 'germans' ? '959-sec-static-bn' : '602-td-bn',
  ) {
    return (
      store
        .documentFor('mod1')
        ?.sides.find((side) => side.id === sideId)
        ?.independents.find((independent) => independent.unitId === unitId) ?? null
    )
  }

  it('marks unit status edits dirty, clears Support on waiting, preserves steps, and clears dirty after saving', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 2, rosterFormation)
    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '10-arm-inf-bn')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.setUnitStatus('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 'waiting')

    expect(formationOf(store)?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.getModuleState('mod1')?.saved).toBe(false)
    expect(store.statusFor('mod1')).toBe('unsaved')

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const writes = contentSource.writes('put')
    const savedDocument = (writes[writes.length - 1]!.body as { content: FormationStateDocument })
      .content
    expect(savedDocument.sides[0]?.formations[0]).toMatchObject({
      supportUnitIds: [],
      units: [
        { unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 },
        { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
      ],
    })
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')

    store.setUnitStatus('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 'in_play')
    expect(formationOf(store)?.units[0]).toEqual({
      unitId: '10-arm-inf-bn',
      status: 'in_play',
      steps: 2,
    })
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.statusFor('mod1')).toBe('unsaved')
  })

  it('does not mark state dirty for no-op unit status edits', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedDocument = store.documentFor('mod1')

    store.setUnitStatus('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 'in_play')
    store.setUnitStatus('mod1', 'cca-4-arm-bde', 'missing', 'waiting')
    store.setUnitStatus('mod1', 'missing', '10-arm-inf-bn', 'waiting')

    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('round-trips waiting status and steps through Save and reload', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterFormation = roster.sides[0]!.formations[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setUnitSteps('mod1', 'cca-4-arm-bde', '37-arm-bn', 1, rosterFormation)
    store.setUnitStatus('mod1', 'cca-4-arm-bde', '37-arm-bn', 'waiting')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedContent = (
      contentSource.writes('put')[0]!.body as { content: FormationStateDocument }
    ).content

    setActivePinia(createPinia())
    login()
    const reloadedStore = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloadedStore.openModule('mod1', roster, 'sys1')

    expect(formationOf(reloadedStore)?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'in_play', steps: 4 },
      { unitId: '37-arm-bn', status: 'waiting', steps: 1 },
    ])
    expect(formationOf(reloadedStore)?.supportUnitIds).toEqual([])
    expect(reloadedStore.getModuleState('mod1')?.warning).toBeNull()
    expect(reloadedStore.statusFor('mod1')).toBe('saved')
  })

  it('defaults saved units missing a status field to in play', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'allies',
              formations: [
                {
                  formationId: 'cca-4-arm-bde',
                  units: [{ unitId: '10-arm-inf-bn', steps: 2 }],
                },
              ],
            },
          ],
        } as unknown as FormationStateDocument),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(formationOf(store)?.units).toEqual([
      { unitId: '10-arm-inf-bn', status: 'in_play', steps: 2 },
      { unitId: '37-arm-bn', status: 'in_play', steps: 3 },
    ])
  })

  it('marks independent unit status, step, and assignment edits dirty and clears Support on reassignment, unassignment, and waiting', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')

    store.setIndependentUnitSteps('mod1', 'allies', '602-td-bn', 2, rosterIndependent)
    expect(independentOf(store)?.steps).toBe(2)
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'in_play')
    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', 'cca-4-arm-bde')
    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '602-td-bn')
    expect(independentOf(store)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(formationOf(store)?.supportUnitIds).toEqual(['602-td-bn'])

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const writes = contentSource.writes('put')
    const savedDocument = (writes[writes.length - 1]!.body as { content: FormationStateDocument })
      .content
    expect(savedDocument.sides[0]?.independents).toEqual([
      {
        unitId: '602-td-bn',
        status: 'in_play',
        steps: 2,
        assignedFormationId: 'cca-4-arm-bde',
      },
    ])
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')

    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', '35-inf-div')
    expect(independentOf(store)?.assignedFormationId).toBe('35-inf-div')
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.toggleFormationSupport('mod1', '35-inf-div', '602-td-bn')
    expect(formationOf(store, '35-inf-div')?.supportUnitIds).toEqual(['602-td-bn'])
    store.unassignIndependentUnit('mod1', 'allies', '602-td-bn')
    expect(independentOf(store)?.assignedFormationId).toBeNull()
    expect(independentOf(store)?.steps).toBe(2)
    expect(formationOf(store, '35-inf-div')?.supportUnitIds).toEqual([])

    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', 'cca-4-arm-bde')
    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '602-td-bn')
    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'waiting')
    expect(independentOf(store)).toEqual({
      unitId: '602-td-bn',
      status: 'waiting',
      steps: 2,
      assignedFormationId: null,
    })
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(formationOf(store)?.units.find((unit) => unit.unitId === '602-td-bn')).toBeUndefined()
  })

  it('does not mark state dirty for no-op independent edits', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedDocument = store.documentFor('mod1')

    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'waiting')
    store.setIndependentUnitSteps('mod1', 'allies', '602-td-bn', 99, rosterIndependent)
    store.adjustIndependentUnitSteps('mod1', 'allies', '602-td-bn', 1, rosterIndependent)
    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', 'cca-4-arm-bde')
    store.unassignIndependentUnit('mod1', 'allies', '602-td-bn')
    store.setIndependentUnitStatus('mod1', 'missing', '602-td-bn', 'in_play')
    store.setIndependentUnitSteps('mod1', 'allies', 'missing', 1, rosterIndependent)
    store.assignIndependentUnit('mod1', 'allies', 'missing', 'cca-4-arm-bde')

    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('round-trips independent status, steps, assignment, and Support through Save and reload', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterIndependent = roster.sides[0]!.independents[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setIndependentUnitSteps('mod1', 'allies', '602-td-bn', 1, rosterIndependent)
    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'in_play')
    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', 'cca-4-arm-bde')
    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', '602-td-bn')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const savedContent = (
      contentSource.writes('put')[0]!.body as { content: FormationStateDocument }
    ).content

    setActivePinia(createPinia())
    login()
    const reloadedStore = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloadedStore.openModule('mod1', roster, 'sys1')

    expect(independentOf(reloadedStore)).toEqual({
      unitId: '602-td-bn',
      status: 'in_play',
      steps: 1,
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(formationOf(reloadedStore)?.supportUnitIds).toEqual(['602-td-bn'])
    expect(reloadedStore.getModuleState('mod1')?.warning).toBeNull()
    expect(reloadedStore.statusFor('mod1')).toBe('saved')
  })

  it('normalizes and warns about unknown assignment targets, waiting assignments, and ineligible independent Support on load', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'allies',
              formations: [
                {
                  formationId: 'cca-4-arm-bde',
                  supportUnitIds: ['602-td-bn'],
                },
              ],
              independents: [
                {
                  unitId: '602-td-bn',
                  status: 'waiting',
                  steps: 1,
                  assignedFormationId: 'cca-4-arm-bde',
                },
              ],
            },
            {
              id: 'germans',
              formations: [{ formationId: '11-pz-div' }],
              independents: [
                {
                  unitId: '959-sec-static-bn',
                  status: 'in_play',
                  steps: 2,
                  assignedFormationId: 'ghost-formation',
                },
              ],
            },
          ],
        } as unknown as FormationStateDocument),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(independentOf(store)).toEqual({
      unitId: '602-td-bn',
      status: 'waiting',
      steps: 1,
      assignedFormationId: null,
    })
    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(independentOf(store, 'germans')).toEqual({
      unitId: '959-sec-static-bn',
      status: 'in_play',
      steps: 2,
      assignedFormationId: null,
    })
    expect(store.getModuleState('mod1')?.warning).toContain('602-td-bn')
    expect(store.getModuleState('mod1')?.warning).toContain('ghost-formation')
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('warns and drops saved Support that references a waiting unit on load', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: {
        data: stateResource({
          version: 3,
          roster,
          sides: [
            {
              id: 'allies',
              formations: [
                {
                  formationId: 'cca-4-arm-bde',
                  supportUnitIds: ['10-arm-inf-bn'],
                  units: [{ unitId: '10-arm-inf-bn', status: 'waiting', steps: 2 }],
                },
              ],
            },
          ],
        } as unknown as FormationStateDocument),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(formationOf(store)?.supportUnitIds).toEqual([])
    expect(formationOf(store)?.units[0]).toEqual({
      unitId: '10-arm-inf-bn',
      status: 'waiting',
      steps: 2,
    })
    expect(store.getModuleState('mod1')?.warning).toContain('10-arm-inf-bn')
    expect(store.statusFor('mod1')).toBe('saved')
  })

  it('updates the derived Dead Pool as store steps reach zero or restore, marking unsaved and surviving save/load', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    const rosterSide = roster.sides[0]!
    const rosterFormation = rosterSide.formations[0]!
    const rosterIndependent = rosterSide.independents[0]!
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'in_play')

    const poolFor = (target: typeof store) => {
      const document = target.documentFor('mod1')!
      const side = document.sides.find((entry) => entry.id === 'allies')!
      return deriveDeadPoolForSide(rosterSide, side.formations, side.independents)
    }

    expect(poolFor(store)).toEqual([])
    store.setUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 0, rosterFormation)
    store.setIndependentUnitSteps('mod1', 'allies', '602-td-bn', 0, rosterIndependent)
    expect(poolFor(store).map((entry) => [entry.unitId, entry.origin, entry.steps])).toEqual([
      ['10-arm-inf-bn', 'CCA/4 Arm Bde', 0],
      ['602-td-bn', 'Independent', 0],
    ])
    expect(store.statusFor('mod1')).toBe('unsaved')

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!) },
    })
    await store.saveModule('mod1', roster)
    expect(store.statusFor('mod1')).toBe('saved')
    const savedContent = (
      contentSource.writes('put')[0]!.body as { content: FormationStateDocument }
    ).content
    expect(savedContent.sides[0]?.formations[0]?.units[0]?.steps).toBe(0)
    expect(savedContent.sides[0]?.independents[0]?.steps).toBe(0)
    expect(JSON.stringify(savedContent)).not.toContain('deadPool')

    setActivePinia(createPinia())
    login()
    const reloaded = useFormationManagerStore()
    contentSource.respondTo('get', stateUrl(), {
      ok: true,
      data: { data: stateResource(savedContent, 'state-1') },
    })
    await reloaded.openModule('mod1', roster, 'sys1')
    expect(poolFor(reloaded).map((entry) => [entry.unitId, entry.origin, entry.steps])).toEqual([
      ['10-arm-inf-bn', 'CCA/4 Arm Bde', 0],
      ['602-td-bn', 'Independent', 0],
    ])
    expect(reloaded.statusFor('mod1')).toBe('saved')

    reloaded.adjustUnitSteps('mod1', 'cca-4-arm-bde', '10-arm-inf-bn', 1, rosterFormation)
    expect(poolFor(reloaded).map((entry) => entry.unitId)).toEqual(['602-td-bn'])
    expect(reloaded.statusFor('mod1')).toBe('unsaved')
    reloaded.adjustIndependentUnitSteps('mod1', 'allies', '602-td-bn', 1, rosterIndependent)
    expect(poolFor(reloaded)).toEqual([])
    expect(reloaded.statusFor('mod1')).toBe('unsaved')
    expect(reloaded.documentFor('mod1')?.sides[0]?.formations[0]?.units[0]?.steps).toBe(1)
    expect(reloaded.documentFor('mod1')?.sides[0]?.independents[0]?.steps).toBe(1)
  })
})

describe('formation manager Support rules and guards', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  it('rejects assigning an independent Static unit through the store without dirtying state', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, '11-pz-div')
    store.setIndependentUnitStatus('mod1', 'germans', '959-sec-static-bn', 'in_play')
    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const savedDocument = store.documentFor('mod1')

    store.assignIndependentUnit('mod1', 'germans', '959-sec-static-bn', '11-pz-div')

    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
    expect(
      store
        .documentFor('mod1')
        ?.sides.find((side) => side.id === 'germans')
        ?.independents.find((unit) => unit.unitId === '959-sec-static-bn')?.assignedFormationId,
    ).toBeNull()
  })

  it('auto-supports Support-only units, locks them in Support and assignment, follows reassignment, and clears on waiting', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRosterWithSupportRules()
    contentSource.respondTo('get', stateUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')

    const formationOf = (formationId: string) =>
      store
        .documentFor('mod1')
        ?.sides.flatMap((side) => side.formations)
        .find((formation) => formation.formationId === formationId)
    const independentOf = (unitId: string) =>
      store
        .documentFor('mod1')
        ?.sides.find((side) => side.id === 'allies')
        ?.independents.find((independent) => independent.unitId === unitId)

    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual(['cca-support-only'])
    expect(independentOf('support-only-ind')).toMatchObject({
      status: 'waiting',
      assignedFormationId: null,
    })

    contentSource.respondTo('put', stateUrl(), {
      ok: true,
      data: { data: stateResource(store.documentFor('mod1')!, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const savedDocument = store.documentFor('mod1')

    store.toggleFormationSupport('mod1', 'cca-4-arm-bde', 'cca-support-only')
    store.clearFormationSupport('mod1', 'cca-4-arm-bde')
    expect(store.documentFor('mod1')).toBe(savedDocument)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)

    store.setFormationSupport('mod1', 'cca-4-arm-bde', ['37-arm-bn'])
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([
      '37-arm-bn',
      'cca-support-only',
    ])
    expect(store.statusFor('mod1')).toBe('unsaved')

    store.setUnitStatus('mod1', 'cca-4-arm-bde', 'cca-support-only', 'waiting')
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual(['37-arm-bn'])
    store.setUnitStatus('mod1', 'cca-4-arm-bde', 'cca-support-only', 'in_play')
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([
      '37-arm-bn',
      'cca-support-only',
    ])

    store.setIndependentUnitStatus('mod1', 'allies', 'support-only-ind', 'in_play')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
    store.assignIndependentUnit('mod1', 'allies', 'support-only-ind', '35-inf-div')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['support-only-ind'])

    store.toggleFormationSupport('mod1', '35-inf-div', 'support-only-ind')
    store.clearFormationSupport('mod1', '35-inf-div')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['support-only-ind'])

    store.assignIndependentUnit('mod1', 'allies', 'support-only-ind', 'cca-4-arm-bde')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([
      '37-arm-bn',
      'cca-support-only',
      'support-only-ind',
    ])

    const assignedSupportOnly = store.documentFor('mod1')
    store.unassignIndependentUnit('mod1', 'allies', 'support-only-ind')
    expect(store.documentFor('mod1')).toBe(assignedSupportOnly)
    expect(independentOf('support-only-ind')).toMatchObject({
      status: 'in_play',
      assignedFormationId: 'cca-4-arm-bde',
    })
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([
      '37-arm-bn',
      'cca-support-only',
      'support-only-ind',
    ])

    store.assignIndependentUnit('mod1', 'allies', 'support-only-ind', '35-inf-div')
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual(['support-only-ind'])
    expect(formationOf('cca-4-arm-bde')?.supportUnitIds).toEqual([
      '37-arm-bn',
      'cca-support-only',
    ])
    store.setIndependentUnitStatus('mod1', 'allies', 'support-only-ind', 'waiting')
    expect(independentOf('support-only-ind')).toMatchObject({
      status: 'waiting',
      assignedFormationId: null,
    })
    expect(formationOf('35-inf-div')?.supportUnitIds).toEqual([])
  })
})

describe('formation manager state v3 snapshot and folders', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
    useOnline().online.value = true
  })

  function moduleUrl(moduleId = 'mod1', systemId = 'sys1'): string {
    return `/systems/${systemId}/modules/${moduleId}/formation-manager-state`
  }

  function resource(content: unknown, id = 'state1') {
    return {
      id,
      name: 'Arracourt',
      content,
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }
  }

  it('starts from the active roster with an embedded snapshot and saves the snapshot', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', moduleUrl(), { ok: true, data: { data: null } })

    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    const document = store.documentFor('mod1')!
    expect(document.version).toBe(3)
    expect(document.roster).toEqual(roster)
    expect(store.rosterFor('mod1')).toEqual(roster)

    contentSource.respondTo('put', moduleUrl(), {
      ok: true,
      data: { data: resource(document, 'state-1') },
    })
    expect(await store.saveModule('mod1', roster)).toBe(true)
    const body = contentSource.writes('put')[0]!.body as {
      name: string
      content: { version: number; roster: FormationRoster }
    }
    expect(body.name).toBe('Arracourt')
    expect(body.content.version).toBe(3)
    expect(body.content.roster).toEqual(roster)
    expect(body.content.roster.sides[0]?.formations[0]?.units[1]?.supportType).toBe('red')
    expect(body.content.roster.sides[0]?.formations[0]?.units[0]?.supportType).toBeNull()
  })

  it('loads the embedded snapshot as authoritative for transitions and saving', async () => {
    login()
    const store = useFormationManagerStore()
    const activeRoster = makeFormationRoster()
    const savedRoster = makeFormationRoster()
    savedRoster.id = 'saved-roster'
    savedRoster.name = 'Snapshot Arracourt'
    savedRoster.sides[0]!.formations[0]!.name = 'Snapshot CCA'
    savedRoster.sides[0]!.formations[0]!.units[1]!.supportType = 'standOff'
    savedRoster.sides[0]!.independents[0]!.static = true
    const saved = addFormationToState(
      createEmptyFormationState(savedRoster),
      savedRoster,
      'cca-4-arm-bde',
    )
    contentSource.respondTo('get', moduleUrl(), {
      ok: true,
      data: { data: resource(saved, 'state-saved') },
    })

    await store.openModule('mod1', activeRoster, 'sys1')

    expect(store.documentFor('mod1')?.roster).toEqual(savedRoster)
    expect(store.rosterFor('mod1')).toEqual(savedRoster)
    expect(store.rosterFor('mod1')?.sides[0]?.formations[0]?.units[1]?.supportType).toBe(
      'standOff',
    )
    expect(store.statusFor('mod1')).toBe('saved')

    // The snapshot marks 602 TD Bn static, so assignment is rejected even though
    // the active module roster allows it.
    store.setIndependentUnitStatus('mod1', 'allies', '602-td-bn', 'in_play')
    const beforeAssign = store.documentFor('mod1')
    store.assignIndependentUnit('mod1', 'allies', '602-td-bn', 'cca-4-arm-bde')
    expect(store.documentFor('mod1')).toBe(beforeAssign)

    contentSource.respondTo('put', moduleUrl(), {
      ok: true,
      data: { data: resource(store.documentFor('mod1'), 'state-saved') },
    })
    expect(await store.saveModule('mod1', activeRoster)).toBe(true)
    const body = contentSource.writes('put')[0]!.body as {
      name: string
      content: { version: number; roster: FormationRoster }
    }
    expect(body.name).toBe('Snapshot Arracourt')
    expect(body.content.version).toBe(3)
    expect(body.content.roster.id).toBe('saved-roster')
    expect(body.content.roster.name).toBe('Snapshot Arracourt')
    expect(body.content.roster.sides[0]?.formations[0]?.units[1]?.supportType).toBe(
      'standOff',
    )
  })

  it('starts empty with a warning when loading version 2 or malformed snapshot state', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', moduleUrl(), {
      ok: true,
      data: {
        data: resource({
          version: 2,
          sides: [],
        }),
      },
    })

    await store.openModule('mod1', roster, 'sys1')

    expect(store.documentFor('mod1')).toEqual(createEmptyFormationState(roster))
    expect(store.getModuleState('mod1')?.warning).toContain('version 2')
    expect(store.statusFor('mod1')).toBe('unsaved')
  })

  it('creates, renames, deletes, and assigns folders through the store without dirtying on no-ops', async () => {
    login()
    const store = useFormationManagerStore()
    const roster = makeFormationRoster()
    contentSource.respondTo('get', moduleUrl(), { ok: true, data: { data: null } })
    await store.openModule('mod1', roster, 'sys1')
    store.addFormation('mod1', roster, 'cca-4-arm-bde')
    store.addFormation('mod1', roster, '35-inf-div')
    contentSource.respondTo('put', moduleUrl(), {
      ok: true,
      data: { data: resource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const saved = store.documentFor('mod1')!

    store.createFolder('mod1', 'allies', 'Reserve')
    expect(store.documentFor('mod1')?.sides[0]?.folders).toEqual(['Reserve'])
    expect(store.getModuleState('mod1')?.dirty).toBe(true)
    store.createFolder('mod1', 'allies', 'Reserve')
    expect(store.documentFor('mod1')?.sides[0]?.folders).toEqual(['Reserve'])

    store.setFormationFolder('mod1', 'cca-4-arm-bde', 'Reserve')
    expect(
      store
        .documentFor('mod1')
        ?.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBe('Reserve')

    store.renameFolder('mod1', 'allies', 'Reserve', 'Line')
    expect(store.documentFor('mod1')?.sides[0]?.folders).toEqual(['Line'])
    expect(
      store
        .documentFor('mod1')
        ?.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBe('Line')

    store.deleteFolder('mod1', 'allies', 'Line')
    expect(store.documentFor('mod1')?.sides[0]?.folders).toEqual([])
    expect(
      store
        .documentFor('mod1')
        ?.sides[0]?.formations.find((formation) => formation.formationId === 'cca-4-arm-bde')
        ?.folder,
    ).toBeNull()
    expect(store.documentFor('mod1')).not.toBe(saved)

    store.createFolder('mod1', 'allies', '')
    store.renameFolder('mod1', 'allies', 'Missing', 'Other')
    store.deleteFolder('mod1', 'allies', 'Missing')
    store.setFormationFolder('mod1', 'missing', 'Line')
    contentSource.respondTo('put', moduleUrl(), {
      ok: true,
      data: { data: resource(store.documentFor('mod1')!, 'state-1') },
    })
    await store.saveModule('mod1', roster)
    const stable = store.documentFor('mod1')
    store.renameFolder('mod1', 'allies', 'Missing', 'Other')
    store.setFormationFolder('mod1', 'cca-4-arm-bde', null)
    store.setFormationFolder('mod1', 'missing', null)
    expect(store.documentFor('mod1')).toBe(stable)
    expect(store.getModuleState('mod1')?.dirty).toBe(false)
  })
})

describe('formation manager display preferences storage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults all display categories visible when storage is missing or malformed', () => {
    const allVisible = {
      fatigue: true,
      artillery: true,
      msr: true,
      preparedDefense: true,
      done: true,
    }

    expect(loadFormationDisplayPreferences()).toEqual(allVisible)

    localStorage.setItem(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY, '{not json')
    expect(loadFormationDisplayPreferences()).toEqual(allVisible)

    localStorage.setItem(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(['fatigue']))
    expect(loadFormationDisplayPreferences()).toEqual(allVisible)

    localStorage.setItem(
      FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        fatigue: false,
        artillery: 'no',
        msr: null,
        preparedDefense: 0,
        done: true,
        extra: false,
      }),
    )
    expect(loadFormationDisplayPreferences()).toEqual({
      fatigue: false,
      artillery: true,
      msr: true,
      preparedDefense: true,
      done: true,
    })
  })

  it('persists toggled display preferences device-locally under a settings key', () => {
    expect(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY).toMatch(/^settings\./)

    saveFormationDisplayPreferences({
      fatigue: false,
      artillery: true,
      msr: false,
      preparedDefense: true,
      done: false,
    })

    expect(
      JSON.parse(localStorage.getItem(FORMATION_DISPLAY_PREFERENCES_STORAGE_KEY) ?? 'null'),
    ).toEqual({
      fatigue: false,
      artillery: true,
      msr: false,
      preparedDefense: true,
      done: false,
    })
    expect(loadFormationDisplayPreferences()).toEqual({
      fatigue: false,
      artillery: true,
      msr: false,
      preparedDefense: true,
      done: false,
    })

    const toggled = toggleFormationDisplayPreference(loadFormationDisplayPreferences(), 'done')
    expect(toggled).toEqual({
      fatigue: false,
      artillery: true,
      msr: false,
      preparedDefense: true,
      done: true,
    })
  })
})
