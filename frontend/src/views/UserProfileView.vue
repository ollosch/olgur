<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { useAuthStore } from '@/stores/auth'
import type { UpdateProfileRequest } from '@/types/domain'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toast } from 'vue-sonner'
import { ArrowLeft } from '@lucide/vue'

const authStore = useAuthStore()
const router = useRouter()

const { defineField, handleSubmit, errors, setErrors } = useForm<UpdateProfileRequest>({
  initialValues: {
    name: authStore.user?.name ?? '',
    email: authStore.user?.email ?? '',
    current_password: '',
  },
})

const [name, nameAttrs] = defineField('name')
const [email, emailAttrs] = defineField('email')
const [currentPassword, currentPasswordAttrs] = defineField('current_password')

const emailChanged = computed(() => email.value !== (authStore.user?.email ?? ''))
const isUnverified = computed(() => !!authStore.user && !authStore.user.email_verified_at)

const onSubmit = handleSubmit(async (values) => {
  const changingEmail = emailChanged.value

  if (changingEmail && !values.current_password) {
    setErrors({ current_password: 'Current password is required to change your email.' })
    return
  }

  const payload: UpdateProfileRequest = {
    name: values.name,
    email: values.email,
  }
  if (changingEmail && values.current_password) {
    payload.current_password = values.current_password
  }

  const result = await authStore.updateProfile(payload)

  if (!result.ok) {
    setErrors(result.errors)
    return
  }

  if (changingEmail) {
    currentPassword.value = ''
    toast.success('Profile updated. Please check your new email address to verify it.')
  } else {
    toast.success('Profile updated.')
  }
})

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

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b border-border px-6 py-3 flex items-center gap-3">
      <Button variant="ghost" size="icon" class="w-8 h-8" @click="goBack()">
        <ArrowLeft class="w-4 h-4" />
      </Button>
      <span class="text-foreground font-semibold text-sm">User Profile</span>
    </header>

    <main class="max-w-lg mx-auto px-6 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Edit Profile</CardTitle>
          <CardDescription>Update your name and email address.</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            v-if="isUnverified"
            data-test="verification-notice"
            class="mb-5 rounded-md border border-border p-4 text-sm space-y-3"
          >
            <p class="text-foreground">
              Your email address is not verified. Please check your inbox for the verification link;
              some features are unavailable until you verify.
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

          <form class="space-y-5" @submit="onSubmit">
            <FieldGroup>
              <Field>
                <FieldLabel>Name</FieldLabel>
                <Input v-model="name" v-bind="nameAttrs" type="text" autocomplete="name" />
              </Field>
              <Field>
                <FieldLabel>Email</FieldLabel>
                <Input v-model="email" v-bind="emailAttrs" type="email" autocomplete="email" />
              </Field>
              <Field v-if="emailChanged">
                <FieldLabel>Current Password</FieldLabel>
                <Input
                  v-model="currentPassword"
                  v-bind="currentPasswordAttrs"
                  type="password"
                  autocomplete="current-password"
                  required
                />
                <div v-if="errors.current_password" class="text-sm text-destructive">
                  {{ errors.current_password }}
                </div>
                <FieldDescription>
                  Confirm your current password to change your email address.
                </FieldDescription>
              </Field>
            </FieldGroup>

            <Button :disabled="authStore.loading" type="submit" class="w-full">
              Save Changes
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  </div>
</template>
