import { watch, toRef, onUnmounted, type MaybeRefOrGetter } from 'vue'
import { useShortcutStore } from '@/stores/shortcut'

/**
 * Calls `shortcutStore.openModal()` while the given open value is true,
 * and `shortcutStore.closeModal()` when the dialog closes. Call this inside
 * any dialog component that should suppress global keyboard shortcuts.
 * The initial value is applied immediately so a dialog that mounts already
 * open (for example after a surface remount) is still counted.
 */
export function useModalShortcutGuard(open: MaybeRefOrGetter<boolean>): void {
  const shortcutStore = useShortcutStore()
  const isOpen = toRef(open)
  let isModalOpen = false

  watch(
    isOpen,
    (openNow) => {
      if (openNow === isModalOpen) return
      isModalOpen = openNow
      if (openNow) {
        shortcutStore.openModal()
      } else {
        shortcutStore.closeModal()
      }
    },
    { immediate: true },
  )

  onUnmounted(() => {
    if (isModalOpen) {
      shortcutStore.closeModal()
    }
  })
}
