import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import App from '../App.vue'
import { useAuthStore } from '@/stores/auth'

describe('App', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function mountApp() {
    const pinia = createPinia()
    setActivePinia(pinia)
    return mount(App, {
      global: {
        plugins: [pinia],
        stubs: {
          RouterView: defineComponent({ template: '<div data-testid="router-view" />' }),
          Toaster: true,
          RulePopupOverlay: true,
          GlobalSearchOverlay: true,
        },
      },
    })
  }

  it('holds the routed shell until auth initialization finishes', async () => {
    const wrapper = mountApp()

    expect(wrapper.find('[data-testid="router-view"]').exists()).toBe(false)

    useAuthStore().initialized = true
    await nextTick()

    expect(wrapper.find('[data-testid="router-view"]').exists()).toBe(true)
  })
})
