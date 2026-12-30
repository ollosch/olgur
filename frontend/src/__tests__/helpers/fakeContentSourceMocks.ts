import { vi } from 'vitest'
import type * as httpModule from '@/lib/http'

/**
 * `vi.mock` factories for specs that talk to the shared in-memory fake content
 * source instead of the network, device cache, or real API client. Call them
 * from the hoisted test setup so each spec still declares which boundaries it
 * replaces without repeating the dynamic-import boilerplate.
 */
export async function useApiMock(): Promise<{ useApi: unknown }> {
  const { contentSource } = await import('./fakeContentSource')
  return { useApi: vi.fn(() => contentSource.api()) }
}

export async function httpRequestMock(
  importOriginal: () => Promise<typeof httpModule>,
): Promise<typeof httpModule> {
  const actual = await importOriginal()
  const { contentSource } = await import('./fakeContentSource')
  return { ...actual, request: contentSource.request }
}

export async function cacheStoreMock(): Promise<{ useCacheStore: unknown }> {
  const { contentSource } = await import('./fakeContentSource')
  return { useCacheStore: vi.fn(() => contentSource.cacheStore()) }
}
