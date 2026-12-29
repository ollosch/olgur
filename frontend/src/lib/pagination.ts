import { API_BASE_URL } from '@/lib/apiConfig'
import type { ApiResult } from '@/lib/http'
import type {
  ApiPaginatedCollection,
  ApiPaginationLinks,
  ApiPaginationMeta,
} from '@/types/domain'

/**
 * Maximum number of pages one collection fetch may follow.
 *
 * Pending Draft changes must be reviewed in full, so the client follows every
 * page. This limit is a safety bound against runaway or looping servers:
 * exceeding it throws instead of silently truncating the collection.
 */
export const MAX_PAGINATION_PAGES = 1000

/** Thrown when a paginated collection is malformed, incomplete, or over limit. */
export class PaginationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PaginationError'
  }
}

export interface PaginatedCollection<T> {
  items: T[]
  meta: ApiPaginationMeta
  links: ApiPaginationLinks
  /**
   * Top-level fields returned alongside the envelope on the first page, such
   * as `draft_revision` on a draft-changes response.
   */
  extra: Record<string, unknown>
  pageCount: number
}

export type PageFetcher = (url: string, options: { signal?: AbortSignal }) => Promise<unknown>

export interface CollectPaginatedOptions {
  signal?: AbortSignal
  /** Override the documented safety limit for tests or specialized callers. */
  maxPages?: number
  /** Override the configured API base URL used to normalize absolute next links. */
  apiBaseUrl?: string
}

export type ApiPageGetter = (
  url: string,
  config?: { signal?: AbortSignal },
) => Promise<ApiResult<unknown>>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

interface ParsedEnvelope<T> extends ApiPaginatedCollection<T> {
  extra: Record<string, unknown>
}

function parseEnvelope<T>(payload: unknown, url: string): ParsedEnvelope<T> {
  if (!isRecord(payload)) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: expected an object with data, links, and meta.`,
    )
  }
  if (!Array.isArray(payload.data)) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: "data" must be an array.`,
    )
  }
  if (!isRecord(payload.meta)) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: "meta" must be an object.`,
    )
  }

  const meta = payload.meta
  if (
    !isPositiveInteger(meta.current_page) ||
    !isPositiveInteger(meta.last_page) ||
    !isPositiveInteger(meta.per_page) ||
    !isNonNegativeInteger(meta.total)
  ) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: "meta" must include positive integer current_page, last_page, per_page and a non-negative integer total.`,
    )
  }
  if (meta.current_page > meta.last_page) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: current_page ${meta.current_page} exceeds last_page ${meta.last_page}.`,
    )
  }

  if (!isRecord(payload.links)) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: "links" must be an object.`,
    )
  }
  const next = payload.links.next
  if (next !== null && (typeof next !== 'string' || next.trim() === '')) {
    throw new PaginationError(
      `Invalid paginated response from ${url}: "links.next" must be a URL string or null.`,
    )
  }

  const extra: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'data' || key === 'links' || key === 'meta') continue
    extra[key] = value
  }

  const links = payload.links as unknown as ApiPaginationLinks
  return {
    data: payload.data as T[],
    meta: {
      current_page: meta.current_page,
      last_page: meta.last_page,
      per_page: meta.per_page,
      total: meta.total,
    },
    links,
    extra,
  }
}

const ABSOLUTE_OR_PROTOCOL_RELATIVE_URL = /^(?:[a-z][a-z\d+.-]*:)?\/\//i

function apiBasePathPrefixes(apiBaseUrl: string): string[] {
  let basePath: string
  try {
    basePath = new URL(apiBaseUrl).pathname.replace(/\/+$/, '')
  } catch {
    return []
  }
  if (basePath === '') return []

  const segments = basePath.split('/').filter(Boolean)
  const prefixes: string[] = []
  for (let index = 0; index < segments.length; index++) {
    prefixes.push(`/${segments.slice(index).join('/')}`)
  }
  return prefixes
}

/**
 * Normalize a server-supplied `links.next` value into the API-relative path
 * expected by axios/`useApi`.
 *
 * Laravel paginators often emit absolute URLs (for example
 * `http://localhost/api/systems/1/draft-changes?page=2`). Passing one straight
 * to axios bypasses the configured `API_BASE_URL` (including any proxy path
 * prefix) and its credentials scope, so absolute links are reduced to their
 * path plus query/hash with the API base path prefix stripped. Origins are
 * ignored because the server may build links from an internal host. Relative
 * links are returned unchanged.
 */
export function normalizePaginationUrl(
  nextUrl: string,
  apiBaseUrl: string = API_BASE_URL,
): string {
  if (!ABSOLUTE_OR_PROTOCOL_RELATIVE_URL.test(nextUrl)) return nextUrl

  let parsed: URL
  try {
    parsed = new URL(nextUrl, apiBaseUrl)
  } catch {
    return nextUrl
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return nextUrl

  let pathname = parsed.pathname
  for (const prefix of apiBasePathPrefixes(apiBaseUrl)) {
    if (pathname === prefix) {
      pathname = '/'
      break
    }
    if (pathname.startsWith(`${prefix}/`)) {
      pathname = pathname.slice(prefix.length)
      break
    }
  }

  return `${pathname}${parsed.search}${parsed.hash}`
}

function splitQuery(url: string): { base: string; query: string } {
  const index = url.indexOf('?')
  if (index === -1) return { base: url, query: '' }
  return { base: url.slice(0, index), query: url.slice(index + 1) }
}

/**
 * Keep every query parameter from the original collection URL (such as
 * `pending=1`) on the next-page request, even if the server supplied a link
 * without it.
 */
function preserveQueryParams(nextUrl: string, originalUrl: string): string {
  const original = splitQuery(originalUrl)
  if (original.query === '') return nextUrl

  const next = splitQuery(nextUrl)
  const nextParams = new URLSearchParams(next.query)
  const originalParams = new URLSearchParams(original.query)
  let added = false
  for (const [key, value] of originalParams) {
    if (nextParams.has(key)) continue
    nextParams.append(key, value)
    added = true
  }
  if (!added) return nextUrl
  return `${next.base}?${nextParams.toString()}`
}

/**
 * Fetch every page of a paginated Laravel collection envelope and assemble the
 * complete item array. Validates each page envelope, requires the next link
 * until the last page, preserves the original query string on subsequent
 * pages, and throws when the page safety limit is exceeded or the assembled
 * item count does not match `meta.total`.
 */
export async function collectPaginated<T>(
  firstUrl: string,
  fetchPage: PageFetcher,
  options: CollectPaginatedOptions = {},
): Promise<PaginatedCollection<T>> {
  const maxPages = options.maxPages ?? MAX_PAGINATION_PAGES
  if (!Number.isInteger(maxPages) || maxPages < 1) {
    throw new PaginationError(`Invalid pagination safety limit: ${String(maxPages)}.`)
  }
  const apiBaseUrl = options.apiBaseUrl ?? API_BASE_URL

  const items: T[] = []
  const visited = new Set<string>()
  let currentUrl = firstUrl
  let pagesFetched = 0
  let extra: Record<string, unknown> = {}
  let lastMeta: ApiPaginationMeta | null = null
  let lastLinks: ApiPaginationLinks | null = null
  let expectedPage: number | null = null

  for (;;) {
    if (pagesFetched >= maxPages) {
      throw new PaginationError(
        `Pagination for ${firstUrl} exceeded the safety limit of ${maxPages} pages.`,
      )
    }
    if (expectedPage === null && pagesFetched !== 0) {
      throw new PaginationError(`Pagination for ${firstUrl} lost its page sequence.`)
    }

    visited.add(currentUrl)
    const payload = await fetchPage(currentUrl, { signal: options.signal })
    const page = parseEnvelope<T>(payload, currentUrl)
    pagesFetched++

    if (expectedPage === null) {
      expectedPage = page.meta.current_page
      extra = page.extra
      if (page.meta.last_page > maxPages) {
        throw new PaginationError(
          `Pagination for ${firstUrl} exceeded the safety limit of ${maxPages} pages (server reported ${page.meta.last_page} pages).`,
        )
      }
    }
    if (page.meta.current_page !== expectedPage) {
      throw new PaginationError(
        `Invalid paginated response from ${currentUrl}: expected page ${expectedPage}, got ${page.meta.current_page}.`,
      )
    }

    items.push(...page.data)
    lastMeta = page.meta
    lastLinks = page.links

    if (page.meta.current_page >= page.meta.last_page) break

    if (page.links.next === null) {
      throw new PaginationError(
        `Invalid paginated response from ${currentUrl}: "links.next" is null before the last page.`,
      )
    }

    const nextUrl = preserveQueryParams(
      normalizePaginationUrl(page.links.next, apiBaseUrl),
      firstUrl,
    )
    if (visited.has(nextUrl)) {
      throw new PaginationError(`Pagination for ${firstUrl} looped back to ${nextUrl}.`)
    }
    expectedPage = page.meta.current_page + 1
    currentUrl = nextUrl
  }

  if (lastMeta === null || lastLinks === null) {
    throw new PaginationError(`Pagination for ${firstUrl} returned no pages.`)
  }
  if (items.length !== lastMeta.total) {
    throw new PaginationError(
      `Incomplete paginated collection from ${firstUrl}: received ${items.length} of ${lastMeta.total} items.`,
    )
  }

  return {
    items,
    meta: lastMeta,
    links: lastLinks,
    extra,
    pageCount: pagesFetched,
  }
}

/**
 * Collect a paginated collection through the existing `useApi().get` wrapper,
 * preserving its `ApiResult` failure and cancellation behavior.
 */
export async function collectApiPaginated<T>(
  firstUrl: string,
  get: ApiPageGetter,
  options: CollectPaginatedOptions = {},
): Promise<PaginatedCollection<T>> {
  return collectPaginated<T>(
    firstUrl,
    async (url, { signal }) => {
      const result = signal ? await get(url, { signal }) : await get(url)
      if (!result.ok) {
        throw new PaginationError(`Failed to fetch paginated collection from ${url}.`)
      }
      return result.data
    },
    options,
  )
}
