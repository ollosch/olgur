import { describe, it, expect, vi } from 'vitest'
import {
  collectApiPaginated,
  collectPaginated,
  MAX_PAGINATION_PAGES,
  normalizePaginationUrl,
  PaginationError,
} from '@/lib/pagination'

function page<T>(
  data: T[],
  overrides: {
    current_page?: number
    last_page?: number
    per_page?: number
    total?: number
    next?: string | null
  } = {},
  extra: Record<string, unknown> = {},
) {
  const currentPage = overrides.current_page ?? 1
  const lastPage = overrides.last_page ?? 1
  return {
    data,
    links: {
      first: '/items?page=1',
      last: `/items?page=${lastPage}`,
      prev: currentPage > 1 ? `/items?page=${currentPage - 1}` : null,
      next: overrides.next === undefined ? (currentPage < lastPage ? `/items?page=${currentPage + 1}` : null) : overrides.next,
    },
    meta: {
      current_page: currentPage,
      last_page: lastPage,
      per_page: overrides.per_page ?? 500,
      total: overrides.total ?? data.length,
    },
    ...extra,
  }
}

describe('normalizePaginationUrl', () => {
  it('leaves relative next links unchanged', () => {
    expect(normalizePaginationUrl('/items?page=2', 'http://localhost/api')).toBe('/items?page=2')
    expect(normalizePaginationUrl('items?page=2', 'http://localhost/api')).toBe('items?page=2')
  })

  it('strips the origin and default API path prefix from absolute links', () => {
    expect(
      normalizePaginationUrl('http://localhost/api/items?page=2', 'http://localhost/api'),
    ).toBe('/items?page=2')
    expect(
      normalizePaginationUrl(
        'https://internal.example.test/api/systems/sys1?pending=1&page=2',
        'https://public.example.test/api',
      ),
    ).toBe('/systems/sys1?pending=1&page=2')
  })

  it('strips a configured nested base path and proxy prefix', () => {
    expect(
      normalizePaginationUrl(
        'https://proxy.example.test/prefix/api/items?page=2',
        'https://proxy.example.test/prefix/api',
      ),
    ).toBe('/items?page=2')
    expect(
      normalizePaginationUrl(
        'https://internal.example.test/api/items?page=2',
        'https://public.example.test/prefix/api',
      ),
    ).toBe('/items?page=2')
  })

  it('handles a root API base and preserves only segment-aligned prefixes', () => {
    expect(
      normalizePaginationUrl('https://api.example.test/items?page=2', 'https://api.example.test'),
    ).toBe('/items?page=2')
    expect(
      normalizePaginationUrl('https://api.example.test/apis/items?page=2', 'https://api.example.test/api'),
    ).toBe('/apis/items?page=2')
  })

  it('normalizes protocol-relative links and keeps the query and hash', () => {
    expect(
      normalizePaginationUrl('//other.example.test/api/items?page=2#top', 'http://localhost/api'),
    ).toBe('/items?page=2#top')
  })
})

describe('collectPaginated', () => {
  it('follows links.next through every page, preserving the original query string', async () => {
    const requested: string[] = []
    const fetchPage = vi.fn(async (url: string) => {
      requested.push(url)
      if (url.includes('page=2')) {
        return page([{ id: '3' }], {
          current_page: 2,
          last_page: 2,
          per_page: 2,
          total: 3,
          next: null,
        })
      }
      return page(
        [{ id: '1' }, { id: '2' }],
        {
          current_page: 1,
          last_page: 2,
          per_page: 2,
          total: 3,
          // Deliberately omit rev: the helper must preserve it from the first URL.
          next: '/systems/sys1/modules/mod1/rules.json?page=2',
        },
        { draft_revision: 9 },
      )
    })

    const result = await collectPaginated<{ id: string }>(
      '/systems/sys1/modules/mod1/rules.json?rev=4',
      fetchPage,
    )

    expect(result.items.map((item) => item.id)).toEqual(['1', '2', '3'])
    expect(result.pageCount).toBe(2)
    expect(result.meta).toEqual({ current_page: 2, last_page: 2, per_page: 2, total: 3 })
    expect(result.extra).toEqual({ draft_revision: 9 })
    expect(requested).toEqual([
      '/systems/sys1/modules/mod1/rules.json?rev=4',
      '/systems/sys1/modules/mod1/rules.json?page=2&rev=4',
    ])
  })

  it('normalizes absolute Laravel next links to API-relative paths', async () => {
    const requested: string[] = []
    const fetchPage = vi.fn(async (url: string) => {
      requested.push(url)
      if (url.includes('page=2')) {
        return page([{ id: '2' }], {
          current_page: 2,
          last_page: 2,
          per_page: 1,
          total: 2,
          next: null,
        })
      }
      return page([{ id: '1' }], {
        current_page: 1,
        last_page: 2,
        per_page: 1,
        total: 2,
        next: 'http://localhost/api/systems/sys1/modules/mod1/draft-changes?pending=1&page=2',
      })
    })

    const result = await collectPaginated<{ id: string }>(
      '/systems/sys1/modules/mod1/draft-changes?pending=1',
      fetchPage,
    )

    expect(result.items).toEqual([{ id: '1' }, { id: '2' }])
    expect(requested).toEqual([
      '/systems/sys1/modules/mod1/draft-changes?pending=1',
      '/systems/sys1/modules/mod1/draft-changes?pending=1&page=2',
    ])
  })

  it('normalizes absolute next links that omit the original query string', async () => {
    const requested: string[] = []
    const fetchPage = vi.fn(async (url: string) => {
      requested.push(url)
      return url.includes('page=2')
        ? page([{ id: '2' }], { current_page: 2, last_page: 2, total: 2, next: null })
        : page([{ id: '1' }], {
            current_page: 1,
            last_page: 2,
            total: 2,
            next: 'https://api.example.test/api/items?page=2',
          })
    })

    await collectPaginated('/items?pending=1', fetchPage, {
      apiBaseUrl: 'https://api.example.test/api',
    })

    expect(requested).toEqual(['/items?pending=1', '/items?page=2&pending=1'])
  })

  it('strips a configured API base path prefix from absolute next links', async () => {
    const requested: string[] = []
    const fetchPage = vi.fn(async (url: string) => {
      requested.push(url)
      return url.includes('page=2')
        ? page([{ id: '2' }], { current_page: 2, last_page: 2, total: 2, next: null })
        : page([{ id: '1' }], {
            current_page: 1,
            last_page: 2,
            total: 2,
            next: 'https://proxy.example.test/prefix/api/items?page=2',
          })
    })

    await collectPaginated('/items', fetchPage, {
      apiBaseUrl: 'https://proxy.example.test/prefix/api',
    })

    expect(requested).toEqual(['/items', '/items?page=2'])
  })

  it('returns an empty collection from a single empty page', async () => {
    const fetchPage = vi.fn(async () => page([]))

    const result = await collectPaginated('https://cdn.example.com/mod1/rules.json', fetchPage)

    expect(result.items).toEqual([])
    expect(result.pageCount).toBe(1)
    expect(result.meta.total).toBe(0)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('accepts an empty final page', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(
        page([{ id: '1' }], {
          current_page: 1,
          last_page: 2,
          per_page: 1,
          total: 1,
          next: '/items?page=2',
        }),
      )
      .mockResolvedValueOnce(
        page([], {
          current_page: 2,
          last_page: 2,
          per_page: 1,
          total: 1,
          next: null,
        }),
      )

    const result = await collectPaginated<{ id: string }>('/items', fetchPage)

    expect(result.items.map((item) => item.id)).toEqual(['1'])
    expect(result.pageCount).toBe(2)
  })

  it.each([
    ['a bare array', []],
    ['a null response', null],
    ['missing data', { links: { next: null }, meta: { current_page: 1, last_page: 1, per_page: 1, total: 0 } }],
    ['non-array data', { data: {}, links: { next: null }, meta: { current_page: 1, last_page: 1, per_page: 1, total: 0 } }],
    ['missing meta', { data: [], links: { next: null } }],
    ['missing links', { data: [], meta: { current_page: 1, last_page: 1, per_page: 1, total: 0 } }],
    ['non-null next without string', { data: [], links: { next: 2 }, meta: { current_page: 1, last_page: 1, per_page: 1, total: 0 } }],
    ['undefined next', { data: [], links: {}, meta: { current_page: 1, last_page: 1, per_page: 1, total: 0 } }],
    ['zero per_page', { data: [], links: { next: null }, meta: { current_page: 1, last_page: 1, per_page: 0, total: 0 } }],
    ['negative total', { data: [], links: { next: null }, meta: { current_page: 1, last_page: 1, per_page: 1, total: -1 } }],
    ['current_page beyond last_page', { data: [], links: { next: null }, meta: { current_page: 2, last_page: 1, per_page: 1, total: 0 } }],
  ])('rejects a malformed envelope: %s', async (_label, payload) => {
    await expect(
      collectPaginated('/items', async () => payload),
    ).rejects.toBeInstanceOf(PaginationError)
  })

  it('rejects a null next link before the last page', async () => {
    await expect(
      collectPaginated('/items', async () =>
        page([{ id: '1' }], {
          current_page: 1,
          last_page: 2,
          per_page: 1,
          total: 2,
          next: null,
        }),
      ),
    ).rejects.toThrow('"links.next" is null before the last page')
  })

  it('rejects a page sequence mismatch', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(
        page([{ id: '1' }], {
          current_page: 1,
          last_page: 3,
          per_page: 1,
          total: 3,
          next: '/items?page=2',
        }),
      )
      .mockResolvedValueOnce(
        page([{ id: '3' }], {
          current_page: 3,
          last_page: 3,
          per_page: 1,
          total: 3,
          next: null,
        }),
      )

    await expect(collectPaginated('/items', fetchPage)).rejects.toThrow(
      'expected page 2, got 3',
    )
  })

  it('rejects a pagination loop', async () => {
    const fetchPage = vi.fn(async () =>
      page([{ id: '1' }], {
        current_page: 1,
        last_page: 2,
        per_page: 1,
        total: 2,
        next: '/items',
      }),
    )

    await expect(collectPaginated('/items', fetchPage)).rejects.toThrow('looped back')
  })

  it('rejects an incomplete collection whose item count does not match total', async () => {
    await expect(
      collectPaginated('/items', async () =>
        page([{ id: '1' }], {
          current_page: 1,
          last_page: 1,
          per_page: 10,
          total: 2,
          next: null,
        }),
      ),
    ).rejects.toThrow('received 1 of 2 items')
  })

  it('throws when the server reports more pages than the safety limit', async () => {
    const fetchPage = vi.fn(async () =>
      page([{ id: '1' }], {
        current_page: 1,
        last_page: MAX_PAGINATION_PAGES + 1,
        per_page: 1,
        total: MAX_PAGINATION_PAGES + 1,
        next: '/items?page=2',
      }),
    )

    await expect(collectPaginated('/items', fetchPage)).rejects.toThrow(
      `safety limit of ${MAX_PAGINATION_PAGES} pages`,
    )
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('throws before exceeding a custom safety page limit', async () => {
    const fetchPage = vi.fn(async (url: string) => {
      const current = Number(new URL(url, 'http://localhost').searchParams.get('page') ?? '1')
      return page([{ id: String(current) }], {
        current_page: current,
        last_page: current === 1 ? 2 : 3,
        per_page: 1,
        total: 3,
        next: `/items?page=${current + 1}`,
      })
    })

    await expect(collectPaginated('/items', fetchPage, { maxPages: 2 })).rejects.toThrow(
      'safety limit of 2 pages',
    )
    expect(fetchPage).toHaveBeenCalledTimes(2)
  })

  it('passes the caller signal to every page fetch', async () => {
    const controller = new AbortController()
    const signals: Array<AbortSignal | undefined> = []
    const fetchPage = vi.fn(async (url: string, options: { signal?: AbortSignal }) => {
      signals.push(options.signal)
      return url.includes('page=2')
        ? page([{ id: '2' }], { current_page: 2, last_page: 2, total: 2, next: null })
        : page([{ id: '1' }], {
            current_page: 1,
            last_page: 2,
            total: 2,
            next: '/items?page=2',
          })
    })

    await collectPaginated('/items', fetchPage, { signal: controller.signal })

    expect(signals).toEqual([controller.signal, controller.signal])
  })
})

describe('collectApiPaginated', () => {
  it('uses the ApiResult get wrapper and throws on a failed page', async () => {
    const get = vi.fn().mockResolvedValueOnce({ ok: true, data: page([{ id: '1' }]) })
    const result = await collectApiPaginated<{ id: string }>('/items', get)

    expect(result.items).toEqual([{ id: '1' }])
    expect(get).toHaveBeenCalledWith('/items')

    const failed = vi.fn().mockResolvedValue({ ok: false, errors: { item: ['Nope'] } })
    await expect(collectApiPaginated('/items', failed)).rejects.toBeInstanceOf(PaginationError)
  })

  it('passes the signal to get when provided', async () => {
    const controller = new AbortController()
    const get = vi.fn().mockResolvedValueOnce({ ok: true, data: page([]) })

    await collectApiPaginated('/items', get, { signal: controller.signal })

    expect(get).toHaveBeenCalledWith('/items', { signal: controller.signal })
  })
})
