import { ref, toValue, type MaybeRefOrGetter } from 'vue'
import { toast } from 'vue-sonner'
import { useMembershipStore } from '@/stores/membership'

interface SimulatedJoinOptions {
  systemId: MaybeRefOrGetter<string>
  /** Runs after a successful join, before the joining state clears. */
  onJoined?: () => void | Promise<void>
}

/**
 * Shared simulated-join flow for System presentation and Module detail:
 * owns the dialog open state, the joining flag, the join request, and its
 * success/error toasts. The caller supplies the entry-specific refresh hook.
 */
export function useSimulatedJoin(options: SimulatedJoinOptions) {
  const membershipStore = useMembershipStore()
  const joinOpen = ref(false)
  const joining = ref(false)

  function openJoin(): void {
    joinOpen.value = true
  }

  function setJoinOpen(open: boolean): void {
    joinOpen.value = open
  }

  async function confirmJoin(): Promise<void> {
    joining.value = true
    try {
      let result: Awaited<ReturnType<typeof membershipStore.joinSystem>>
      try {
        result = await membershipStore.joinSystem(toValue(options.systemId))
      } catch {
        toast.error('Could not join this system. Self-service joining may be disabled.')
        return
      }

      if (!result.ok) {
        toast.error('Could not join this system. Please try again.')
        return
      }

      joinOpen.value = false
      toast.success('Payment simulated. You now have access to this system.')

      // The join already succeeded; a post-join refresh failure must not be
      // reported as a join failure. Keep joining true until the refresh settles.
      try {
        await options.onJoined?.()
      } catch {
        // Best-effort refresh after a successful join.
      }
    } finally {
      joining.value = false
    }
  }

  return {
    joinOpen,
    joining,
    openJoin,
    setJoinOpen,
    confirmJoin,
  }
}
