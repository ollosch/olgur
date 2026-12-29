import { computed } from 'vue'
import { toast } from 'vue-sonner'
import { useAuthStore } from '@/stores/auth'

export function useEmailVerification() {
  const authStore = useAuthStore()
  const isUnverified = computed(() => !!authStore.user && !authStore.user.email_verified_at)

  async function resendVerification(): Promise<void> {
    try {
      const result = await authStore.resendVerificationEmail()
      if (result.ok) {
        toast.success('Verification email sent.')
      }
    } catch {
      toast.error('Could not send verification email. Please try again.')
    }
  }

  return { authStore, isUnverified, resendVerification }
}
