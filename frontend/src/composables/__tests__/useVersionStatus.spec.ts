import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@/composables/useApi', async () => (await import('../../__tests__/helpers/fakeContentSourceMocks')).useApiMock())
vi.mock('@/stores/cacheStore', async () => (await import('../../__tests__/helpers/fakeContentSourceMocks')).cacheStoreMock())

import { useContentStore } from '@/stores/content'
import { useVersionStatus } from '@/composables/useVersionStatus'
import { contentSource } from '../../__tests__/helpers/fakeContentSource'
import type { SeedManifestOptions } from '../../__tests__/helpers/fakeContentSource'

async function loadManifest(entry?: Partial<SeedManifestOptions>): Promise<void> {
  contentSource.seedServerSystem({ id: 'sys1', modules: [{ id: 'mod1' }] })
  if (entry !== undefined) contentSource.seedManifest({ moduleId: 'mod1', ...entry })
  await useContentStore().fetchManifest('sys1')
}

describe('useVersionStatus', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    contentSource.reset()
  })

  it('reports no released version when the module has no manifest entry', async () => {
    await loadManifest()
    const { displayVersion, releasedAt, hasReleasedVersion } = useVersionStatus('mod1')
    expect(displayVersion.value).toBe('No released version')
    expect(releasedAt.value).toBeNull()
    expect(hasReleasedVersion.value).toBe(false)
  })

  it.each([
    [0, 'v1.4'],
    [3, 'v1.4 rev3'],
  ])('formats version with revision %i and reads the release timestamp', async (revision, expected) => {
    await loadManifest({ versionString: '1.4', revision })
    const { displayVersion, releasedAt, hasReleasedVersion } = useVersionStatus('mod1')
    expect(displayVersion.value).toBe(expected)
    expect(releasedAt.value).toBe('2024-01-01T00:00:00Z')
    expect(hasReleasedVersion.value).toBe(true)
  })

  it('derives draft availability from the module permission map', async () => {
    const { isDraftContent } = useVersionStatus('mod1')
    expect(isDraftContent.value).toBe(false)

    await contentSource.seedSystem({
      modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
    })

    expect(useVersionStatus('mod1').isDraftContent.value).toBe(true)
  })
})
