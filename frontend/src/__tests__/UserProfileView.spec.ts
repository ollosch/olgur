import { describe, it, expect, vi, beforeEach } from 'vitest'
import { reactive } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent } from 'vue'

const { mockUpdateProfile, mockResendVerificationEmail, mockToastSuccess, mockToastError } =
  vi.hoisted(() => ({
    mockUpdateProfile: vi.fn(),
    mockResendVerificationEmail: vi.fn(),
    mockToastSuccess: vi.fn(),
    mockToastError: vi.fn(),
  }))

const mockAuthStore = reactive({
  user: null as Record<string, unknown> | null,
  loading: false,
  updateProfile: mockUpdateProfile,
  resendVerificationEmail: mockResendVerificationEmail,
})

vi.mock('@/stores/auth', () => ({
  useAuthStore: vi.fn(() => mockAuthStore),
}))

vi.mock('vue-sonner', () => ({
  toast: { success: mockToastSuccess, error: mockToastError },
}))

vi.mock('@/components/ui/button', () => ({
  Button: defineComponent({ template: '<button v-bind="$attrs"><slot /></button>' }),
}))
vi.mock('@/components/ui/card', () => ({
  Card: defineComponent({ template: '<div><slot /></div>' }),
  CardContent: defineComponent({ template: '<div><slot /></div>' }),
  CardDescription: defineComponent({ template: '<div><slot /></div>' }),
  CardHeader: defineComponent({ template: '<div><slot /></div>' }),
  CardTitle: defineComponent({ template: '<div><slot /></div>' }),
}))
vi.mock('@/components/ui/field', () => ({
  Field: defineComponent({ template: '<div><slot /></div>' }),
  FieldDescription: defineComponent({ template: '<div><slot /></div>' }),
  FieldGroup: defineComponent({ template: '<div><slot /></div>' }),
  FieldLabel: defineComponent({ template: '<label><slot /></label>' }),
}))
vi.mock('@/components/ui/input', () => ({
  Input: defineComponent({
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template:
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" v-bind="$attrs" />',
  }),
}))

import UserProfileView from '@/views/UserProfileView.vue'

function makeUser(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'user1',
    name: 'Alice',
    email: 'alice@example.com',
    email_verified_at: '2024-01-01T00:00:00Z',
    super_admin: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  }
}

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/profile', name: 'profile', component: UserProfileView },
      { path: '/', name: 'home', component: defineComponent({ template: '<div/>' }) },
    ],
  })
}

async function mountView() {
  const router = buildRouter()
  await router.push({ name: 'profile' })
  const wrapper = mount(UserProfileView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('UserProfileView', () => {
  beforeEach(() => {
    mockAuthStore.user = makeUser()
    mockAuthStore.loading = false
    mockUpdateProfile.mockReset()
    mockResendVerificationEmail.mockReset()
    mockToastSuccess.mockReset()
    mockToastError.mockReset()
  })

  it('does not show the current password field when the email is unchanged', async () => {
    const wrapper = await mountView()

    expect(wrapper.find('input[autocomplete="current-password"]').exists()).toBe(false)
  })

  it('shows and requires the current password when the email changes', async () => {
    mockUpdateProfile.mockResolvedValue({
      ok: true,
      data: makeUser({ email: 'new@example.com', email_verified_at: null }),
    })
    const wrapper = await mountView()

    const emailInput = wrapper.find('input[type="email"]')
    await emailInput.setValue('new@example.com')
    await flushPromises()

    const passwordInput = wrapper.find('input[autocomplete="current-password"]')
    expect(passwordInput.exists()).toBe(true)
    expect(passwordInput.attributes('required')).toBeDefined()

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mockUpdateProfile).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Current password is required')
  })

  it('submits current_password when changing email and shows the verification notice', async () => {
    const updated = makeUser({ email: 'new@example.com', email_verified_at: null })
    mockUpdateProfile.mockImplementation(async () => {
      mockAuthStore.user = updated
      return { ok: true, data: updated }
    })
    const wrapper = await mountView()

    await wrapper.find('input[type="email"]').setValue('new@example.com')
    await flushPromises()
    await wrapper.find('input[autocomplete="current-password"]').setValue('password')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockUpdateProfile).toHaveBeenCalledWith({
      name: 'Alice',
      email: 'new@example.com',
      current_password: 'password',
    })
    expect(mockToastSuccess).toHaveBeenCalledWith(
      'Profile updated. Please check your new email address to verify it.',
    )
    expect(wrapper.find('[data-test="verification-notice"]').exists()).toBe(true)
  })

  it('submits name-only updates without current_password and preserves verification messaging', async () => {
    mockUpdateProfile.mockResolvedValue({ ok: true, data: mockAuthStore.user })
    const wrapper = await mountView()

    await wrapper.find('input[type="text"]').setValue('Alice Updated')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockUpdateProfile).toHaveBeenCalledWith({
      name: 'Alice Updated',
      email: 'alice@example.com',
    })
    expect(wrapper.find('[data-test="verification-notice"]').exists()).toBe(false)
    expect(mockToastSuccess).toHaveBeenCalledWith('Profile updated.')
  })

  it('shows backend validation errors from updateProfile', async () => {
    mockUpdateProfile.mockResolvedValue({
      ok: false,
      errors: { current_password: 'The password is incorrect.' },
    })
    const wrapper = await mountView()

    await wrapper.find('input[type="email"]').setValue('new@example.com')
    await flushPromises()
    await wrapper.find('input[autocomplete="current-password"]').setValue('wrong')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('The password is incorrect.')
  })

  it('shows the verification notice for an unverified user and resends the email', async () => {
    mockAuthStore.user = makeUser({ email_verified_at: null })
    mockResendVerificationEmail.mockResolvedValue({ ok: true, data: undefined })
    const wrapper = await mountView()

    expect(wrapper.find('[data-test="verification-notice"]').exists()).toBe(true)
    await wrapper.find('[data-test="resend-verification"]').trigger('click')
    await flushPromises()

    expect(mockResendVerificationEmail).toHaveBeenCalled()
    expect(mockToastSuccess).toHaveBeenCalledWith('Verification email sent.')
  })
})
