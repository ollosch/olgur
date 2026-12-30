import { computed } from 'vue'
import { defineStore } from 'pinia'
import { useMediaQuery } from '@vueuse/core'
import { SCREEN_LARGE_QUERY } from '@/lib/utils'

export type ScreenSize = 'large' | 'small'

/**
 * The single shared responsive screen-size state. Large is >=1024px and small
 * is below it; both panels and the shell read this one store.
 */
export const useScreenSizeStore = defineStore('screenSize', () => {
  const isLarge = useMediaQuery(SCREEN_LARGE_QUERY)
  const screenSize = computed<ScreenSize>(() => (isLarge.value ? 'large' : 'small'))

  return { isLarge, screenSize }
})
