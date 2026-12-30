import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useApi } from '@/composables/useApi'
import { useReaderSessionStore } from '@/stores/readerSession'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import type { ApiResult } from '@/lib/http'
import type {
  ApiResource,
  ProofreadEntityType,
  ProofreadEntityStatus,
  ProofreadStatus,
  ProofreadStatusKey,
} from '@/types/domain'

export const useProofreadStore = defineStore('proofread', () => {
  const systemStore = useSystemStore()
  const contentStore = useContentStore()
  const { get, post, del } = useApi()

  const statusMap = ref<Record<ProofreadStatusKey, ProofreadEntityStatus>>({})
  const threshold = ref(3)

  function statusKey(entityType: ProofreadEntityType, entityId: string): ProofreadStatusKey {
    return `${entityType}:${entityId}`
  }

  /**
   * Whether proofread status is worth fetching: the current user can proofread
   * at least one module of this system. The content store owns the permission
   * and read-only conjunction.
   */
  const canProofread = computed((): boolean => contentStore.canProofreadAnyModule)

  function applyStatus(status: ProofreadStatus): void {
    threshold.value = status.threshold
    statusMap.value = status.proofreads
  }

  async function fetchStatus(systemId: string): Promise<void> {
    await useReaderSessionStore().run(systemId, 'background', async (session) => {
      // A deliberate cancellation when leaving or switching a System is
      // dropped by the session; any real error still reaches the global handler.
      const result = await get<ApiResource<ProofreadStatus>>(`/systems/${systemId}/proofreads`, {
        signal: session.signal,
      })
      if (!session.isCurrent() || systemStore.currentSystem?.id !== systemId) return
      if (result.ok) {
        applyStatus(result.data.data)
      }
    })
  }

  async function record(entityType: ProofreadEntityType, entityId: string): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId) return
    await useReaderSessionStore().run(systemId, 'background', async (session) => {
      const result = await post<
        ApiResource<ProofreadStatus>,
        { entity_type: ProofreadEntityType; entity_id: string }
      >(
        `/systems/${systemId}/proofreads`,
        { entity_type: entityType, entity_id: entityId },
        { signal: session.signal },
      )
      if (result.ok && session.isCurrent()) {
        applyStatus(result.data.data)
      }
    })
  }

  async function remove(entityType: ProofreadEntityType, entityId: string): Promise<void> {
    const systemId = systemStore.currentSystem?.id
    if (!systemId) return
    await useReaderSessionStore().run(systemId, 'background', async (session) => {
      const result = await del<void>(
        `/systems/${systemId}/proofreads/${entityType}/${entityId}`,
        undefined,
        {
          signal: session.signal,
        },
      )
      if (result.ok && session.isCurrent()) {
        await fetchStatus(systemId)
      }
    })
  }

  async function resetModule(systemId: string, moduleId: string): Promise<ApiResult<void>> {
    const result = await useReaderSessionStore().run(systemId, 'background', async (session) => {
      const response = await del<void>(
        `/systems/${systemId}/modules/${moduleId}/proofreads`,
        undefined,
        { signal: session.signal },
      )
      if (!response.ok) return response
      if (!session.isCurrent()) return { ok: false as const, errors: {} }
      await fetchStatus(systemId)
      return { ok: true as const, data: undefined }
    })
    return result ?? { ok: false, errors: {} }
  }

  function countFor(entityType: ProofreadEntityType, entityId: string): number {
    return statusMap.value[statusKey(entityType, entityId)]?.count ?? 0
  }

  function isDone(entityType: ProofreadEntityType, entityId: string): boolean {
    return countFor(entityType, entityId) >= threshold.value
  }

  function hasMarked(entityType: ProofreadEntityType, entityId: string): boolean {
    return statusMap.value[statusKey(entityType, entityId)]?.me ?? false
  }

  function clear(): void {
    statusMap.value = {}
    threshold.value = 3
  }

  return {
    statusMap,
    threshold,
    canProofread,
    fetchStatus,
    record,
    remove,
    resetModule,
    countFor,
    isDone,
    hasMarked,
    clear,
  }
})
