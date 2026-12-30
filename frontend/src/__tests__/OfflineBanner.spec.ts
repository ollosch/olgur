import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import OfflineBanner from '@/components/OfflineBanner.vue'
import { useContentStore } from '@/stores/content'
import { useOnline } from '@/composables/useOnline'

function mountBanner() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(OfflineBanner, {
    global: { plugins: [pinia] },
  })
  return { wrapper, contentStore: useContentStore(pinia) }
}

describe('OfflineBanner', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useOnline().online.value = true
  })

  afterEach(() => {
    useOnline().online.value = true
  })

  it('stays hidden while online and not in local-reader mode', () => {
    const { wrapper } = mountBanner()

    expect(wrapper.find('[data-test="offline-banner"]').exists()).toBe(false)
  })

  it('dismisses on click and returns when connectivity changes', async () => {
    const { wrapper } = mountBanner()
    const online = useOnline()

    online.online.value = false
    await nextTick()
    expect(wrapper.find('[data-test="offline-banner"]').text()).toContain('You are offline')

    await wrapper.find('[data-test="offline-banner-dismiss"]').trigger('click')
    expect(wrapper.find('[data-test="offline-banner"]').exists()).toBe(false)

    online.online.value = true
    await nextTick()
    online.online.value = false
    await nextTick()

    expect(wrapper.find('[data-test="offline-banner"]').text()).toContain('You are offline')
  })

  it('re-shows when the reader state changes', async () => {
    const { wrapper, contentStore } = mountBanner()

    contentStore.setLocalReader(true)
    await nextTick()
    expect(wrapper.find('[data-test="offline-banner"]').text()).toContain(
      'You are signed out — showing cached released content in read-only mode.',
    )

    await wrapper.find('[data-test="offline-banner-dismiss"]').trigger('click')
    expect(wrapper.find('[data-test="offline-banner"]').exists()).toBe(false)

    useOnline().online.value = false
    await nextTick()

    expect(wrapper.find('[data-test="offline-banner"]').text()).toContain(
      'You are offline — showing cached released content in read-only mode.',
    )
  })
})
