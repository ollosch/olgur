import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

// ─── Install the fake content source at both read boundaries ─────────────────

vi.mock('@/composables/useApi', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
})

vi.mock('@/stores/cacheStore', async () => {
  const { contentSource } = await import('../../__tests__/helpers/fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
})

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

  // ── displayVersion ─────────────────────────────────────────────────────────

  describe('displayVersion', () => {
    it('returns "No released version" when no manifest entry', async () => {
      await loadManifest()
      const { displayVersion } = useVersionStatus('mod1')
      expect(displayVersion.value).toBe('No released version')
    })

    it('returns "v1.4" when revision is 0', async () => {
      await loadManifest({ versionString: '1.4', revision: 0 })
      const { displayVersion } = useVersionStatus('mod1')
      expect(displayVersion.value).toBe('v1.4')
    })

    it('returns "v1.4 rev3" when revision is 3', async () => {
      await loadManifest({ versionString: '1.4', revision: 3 })
      const { displayVersion } = useVersionStatus('mod1')
      expect(displayVersion.value).toBe('v1.4 rev3')
    })
  })

  // ── releasedAt ────────────────────────────────────────────────────────────

  describe('releasedAt', () => {
    it('is null when no manifest entry', async () => {
      await loadManifest()
      const { releasedAt } = useVersionStatus('mod1')
      expect(releasedAt.value).toBeNull()
    })

    it('returns the release timestamp from the manifest entry', async () => {
      // The shared manifest fixture fixes released_at; read it back rather than
      // inventing a different timestamp.
      await loadManifest({})
      const releasedAt = useContentStore().manifestByModule['mod1']?.released_at

      expect(useVersionStatus('mod1').releasedAt.value).toBe(releasedAt)
      expect(releasedAt).toBe('2024-01-01T00:00:00Z')
    })
  })

  // ── hasReleasedVersion ─────────────────────────────────────────────────────

  describe('hasReleasedVersion', () => {
    it('is false when no manifest entry', async () => {
      await loadManifest()
      const { hasReleasedVersion } = useVersionStatus('mod1')
      expect(hasReleasedVersion.value).toBe(false)
    })

    it('is true when a manifest entry exists', async () => {
      await loadManifest({})
      const { hasReleasedVersion } = useVersionStatus('mod1')
      expect(hasReleasedVersion.value).toBe(true)
    })
  })

  // ── isDraftContent ──────────────────────────────────────────────────────────

  describe('isDraftContent', () => {
    it('is false when the module has no permission map', () => {
      const { isDraftContent } = useVersionStatus('mod1')
      expect(isDraftContent.value).toBe(false)
    })

    it('is true when the module grants content.view_draft', async () => {
      await contentSource.seedSystem({
        modules: [{ id: 'mod1', permissions: { 'content.view_draft': true } }],
      })

      const { isDraftContent } = useVersionStatus('mod1')
      expect(isDraftContent.value).toBe(true)
    })
  })
})
