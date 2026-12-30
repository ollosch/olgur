import { computed, ref, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { mediaImageContextFor, mediaImageUrl } from '@/lib/renderContent'
import { useSystemStore } from '@/stores/system'
import type { AslUnit } from '@/tools/tank/types'

/** Resolved front/back counter image URLs and independent load-error state. */
export interface UseUnitCounterImagesResult {
  frontUrl: ComputedRef<string | null>
  backUrl: ComputedRef<string | null>
  frontVisible: ComputedRef<boolean>
  backVisible: ComputedRef<boolean>
  anyVisible: ComputedRef<boolean>
  onFrontError: () => void
  onBackError: () => void
}

function backCounterFilename(unit: AslUnit): string | null {
  const slug = unit.slug.trim()
  if (slug !== '') return `${slug}_back.png`
  const frontFilename = unit.counterImage
  if (!frontFilename) return null
  const stem = frontFilename.replace(/\.[^./\\]+$/, '')
  return stem === '' ? null : `${stem}_back.png`
}

/**
 * Resolve a unit's front and expected back counter image URLs from the owning
 * System/Module media context, hiding absent/failed images and resetting their
 * independent failure state when the unit, filename, or slug changes.
 */
export function useUnitCounterImages(
  unit: MaybeRefOrGetter<AslUnit>,
): UseUnitCounterImagesResult {
  const systemStore = useSystemStore()

  const imageContext = computed(() => {
    const value = toValue(unit)
    return mediaImageContextFor(
      systemStore.currentSystem?.slug,
      systemStore.modules,
      value.moduleId,
    )
  })

  const frontUrl = computed(() => {
    const filename = toValue(unit).counterImage
    if (!filename) return null
    return mediaImageUrl(imageContext.value, 'units', filename)
  })

  const backUrl = computed(() => {
    const filename = backCounterFilename(toValue(unit))
    if (!filename) return null
    return mediaImageUrl(imageContext.value, 'units', filename)
  })

  const frontFailed = ref(false)
  const backFailed = ref(false)

  watch(
    () => {
      const value = toValue(unit)
      return [value.id, value.counterImage, value.slug, frontUrl.value, backUrl.value] as const
    },
    () => {
      frontFailed.value = false
      backFailed.value = false
    },
  )

  const frontVisible = computed(() => frontUrl.value !== null && !frontFailed.value)
  const backVisible = computed(() => backUrl.value !== null && !backFailed.value)

  return {
    frontUrl,
    backUrl,
    frontVisible,
    backVisible,
    anyVisible: computed(() => frontVisible.value || backVisible.value),
    onFrontError: () => {
      frontFailed.value = true
    },
    onBackError: () => {
      backFailed.value = true
    },
  }
}
