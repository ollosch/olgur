<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { useEmailVerification } from '@/composables/useEmailVerification'

interface Props {
  variant?: 'page' | 'inline'
  showEditProfile?: boolean
}

withDefaults(defineProps<Props>(), {
  variant: 'page',
  showEditProfile: false,
})

const emit = defineEmits<{ editProfile: [] }>()

const { authStore, resendVerification } = useEmailVerification()
</script>

<template>
  <div
    v-if="variant === 'page'"
    data-test="verification-notice"
    class="space-y-4 rounded-md border border-border p-5"
  >
    <h1 class="text-foreground text-xl font-semibold">Verify your email</h1>
    <p class="text-muted-foreground text-sm">
      Please verify your email address to access systems and content. Check your inbox for the
      verification link, or request a new one below.
    </p>
    <div class="flex items-center gap-3">
      <Button
        data-test="resend-verification"
        size="sm"
        :disabled="authStore.loading"
        @click="resendVerification"
      >
        Resend verification email
      </Button>
      <Button
        v-if="showEditProfile"
        size="sm"
        variant="ghost"
        @click="emit('editProfile')"
      >
        Edit Profile
      </Button>
    </div>
  </div>

  <div
    v-else
    data-test="verification-notice"
    class="mb-5 rounded-md border border-border p-4 text-sm space-y-3"
  >
    <p class="text-foreground">
      Your email address is not verified. Please check your inbox for the verification link; some
      features are unavailable until you verify.
    </p>
    <Button
      data-test="resend-verification"
      type="button"
      variant="outline"
      size="sm"
      :disabled="authStore.loading"
      @click="resendVerification"
    >
      Resend verification email
    </Button>
  </div>
</template>
