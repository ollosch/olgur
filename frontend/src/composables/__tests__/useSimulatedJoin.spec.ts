import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { mockToastSuccess, mockToastError } = vi.hoisted(() => ({
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

import { useSimulatedJoin } from '@/composables/useSimulatedJoin'
import { useMembershipStore } from '@/stores/membership'
import { makeMembership } from '../../__tests__/helpers/fakeContentSource'

function mountJoin(options: Parameters<typeof useSimulatedJoin>[0]) {
  let join!: ReturnType<typeof useSimulatedJoin>
  const Harness = defineComponent({
    setup() {
      join = useSimulatedJoin(options)
      return () => h('div')
    },
  })
  const wrapper = mount(Harness)
  return { wrapper, join }
}

describe('useSimulatedJoin', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not report a post-join refresh failure as a join failure', async () => {
    const membershipStore = useMembershipStore()
    vi.spyOn(membershipStore, 'joinSystem').mockResolvedValue({
      ok: true,
      data: makeMembership('sys1'),
    })
    let refreshed = false
    const { join } = mountJoin({
      systemId: 'sys1',
      onJoined: async () => {
        refreshed = true
        throw new Error('refresh failed')
      },
    })

    join.openJoin()
    await expect(join.confirmJoin()).resolves.toBeUndefined()

    expect(refreshed).toBe(true)
    expect(join.joinOpen.value).toBe(false)
    expect(join.joining.value).toBe(false)
    expect(mockToastSuccess).toHaveBeenCalledWith(
      'Payment simulated. You now have access to this system.',
    )
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('keeps joining true until the post-join refresh settles', async () => {
    const membershipStore = useMembershipStore()
    vi.spyOn(membershipStore, 'joinSystem').mockResolvedValue({
      ok: true,
      data: makeMembership('sys1'),
    })
    let resolveRefresh!: () => void
    const { join } = mountJoin({
      systemId: 'sys1',
      onJoined: () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve
        }),
    })

    join.openJoin()
    const pending = join.confirmJoin()
    await flushPromises()

    expect(join.joining.value).toBe(true)

    resolveRefresh()
    await pending

    expect(join.joining.value).toBe(false)
    expect(mockToastError).not.toHaveBeenCalled()
  })

  it('reports a rejected join and keeps the dialog open', async () => {
    const membershipStore = useMembershipStore()
    vi.spyOn(membershipStore, 'joinSystem').mockRejectedValue(new Error('forbidden'))
    const onJoined = vi.fn()
    const { join } = mountJoin({ systemId: 'sys1', onJoined })

    join.openJoin()
    await join.confirmJoin()

    expect(mockToastError).toHaveBeenCalledWith(
      'Could not join this system. Self-service joining may be disabled.',
    )
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(join.joinOpen.value).toBe(true)
    expect(join.joining.value).toBe(false)
    expect(onJoined).not.toHaveBeenCalled()
  })

  it('reports an unsuccessful join response and keeps the dialog open', async () => {
    const membershipStore = useMembershipStore()
    vi.spyOn(membershipStore, 'joinSystem').mockResolvedValue({ ok: false, errors: {} })
    const onJoined = vi.fn()
    const { join } = mountJoin({ systemId: 'sys1', onJoined })

    join.openJoin()
    await join.confirmJoin()

    expect(mockToastError).toHaveBeenCalledWith('Could not join this system. Please try again.')
    expect(mockToastSuccess).not.toHaveBeenCalled()
    expect(join.joinOpen.value).toBe(true)
    expect(join.joining.value).toBe(false)
    expect(onJoined).not.toHaveBeenCalled()
  })
})
