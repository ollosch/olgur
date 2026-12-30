<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSystemStore } from '@/stores/system'
import { useNonReaderEntryStore } from '@/stores/nonReaderEntry'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import MetadataEditForm from '@/components/systems/MetadataEditForm.vue'
import {
  emptyMetadataFormValues,
  type MetadataFormConfig,
  type MetadataFormValues,
} from '@/components/systems/metadataForm'
import type { ApiResult } from '@/lib/http'
import type { System, SystemConfig } from '@/types/domain'

const route = useRoute()
const systemStore = useSystemStore()
const nonReaderEntry = useNonReaderEntryStore()

const systemId = computed(() => route.params.systemId as string)
const loading = ref(true)
const formValues = ref<MetadataFormValues>(emptyMetadataFormValues())
const collapseExamples = ref(false)
const showImages = ref(true)
const tocDepth = ref(0)

const system = computed<System | null>(() =>
  systemStore.currentSystem?.id === systemId.value ? systemStore.currentSystem : null,
)

const canManage = computed(() => system.value?.permissions?.['system.manage'] ?? false)

const config = computed<SystemConfig>(
  () =>
    system.value?.config ?? {
      global_rule_numbers: false,
      toc_depth: 0,
      proofread_threshold: 3,
      cover_image: null,
      collapse_examples: false,
      show_images: true,
    },
)

const formConfig = computed<MetadataFormConfig>(() => ({
  title: 'Edit System',
  description: "Update this system's name, description and cover image.",
  testPrefix: 'system',
  entityName: system.value?.name ?? '',
  notFoundMessage: 'System not found.',
  notAllowedMessage: 'You do not have permission to edit this system.',
  successMessage: 'System updated.',
  errorMessage: 'Could not save the system.',
}))

function fillForm(sys: System): void {
  formValues.value = {
    name: sys.name,
    description: sys.description ?? '',
    cover_image: sys.config?.cover_image ?? '',
  }
  collapseExamples.value = sys.config?.collapse_examples ?? false
  showImages.value = sys.config?.show_images ?? true
  tocDepth.value = sys.config?.toc_depth ?? 0
}

async function load(): Promise<void> {
  loading.value = true
  await nonReaderEntry.enter(systemId.value, { reload: true })

  const sys = systemStore.currentSystem
  if (sys) fillForm(sys)

  loading.value = false
}

onMounted(load)
watch(systemId, load)

async function save(values: MetadataFormValues): Promise<ApiResult<unknown>> {
  const sys = system.value
  if (!sys) return { ok: false, errors: {} }

  const image = values.cover_image.trim()
  const current = config.value

  return systemStore.updateSystem(systemId.value, {
    name: values.name,
    description: values.description,
    config: {
      global_rule_numbers: current.global_rule_numbers,
      toc_depth: tocDepth.value,
      proofread_threshold: current.proofread_threshold,
      cover_image: image === '' ? null : image,
      collapse_examples: collapseExamples.value,
      show_images: showImages.value,
    },
  })
}
</script>

<template>
  <MetadataEditForm
    :loading="loading"
    :not-found="!system"
    :allowed="canManage"
    :system-id="systemId"
    :initial-values="formValues"
    :saving="systemStore.loading"
    :config="formConfig"
    :save="save"
  >
    <div class="space-y-3">
      <div class="space-y-1.5">
        <Label for="system-toc-depth">Table of Contents Depth</Label>
        <Input
          id="system-toc-depth"
          data-test="system-toc-depth"
          :model-value="tocDepth"
          type="number"
          min="0"
          placeholder="0"
          @update:model-value="tocDepth = Number($event)"
        />
      </div>
      <div class="flex items-center gap-2">
        <Checkbox
          id="system-collapse-examples"
          data-test="system-collapse-examples"
          :model-value="collapseExamples"
          @update:model-value="collapseExamples = $event as boolean"
        />
        <Label for="system-collapse-examples">Collapse examples</Label>
      </div>
      <div class="flex items-center gap-2">
        <Checkbox
          id="system-show-images"
          data-test="system-show-images"
          :model-value="showImages"
          @update:model-value="showImages = $event as boolean"
        />
        <Label for="system-show-images">Show images</Label>
      </div>
    </div>
  </MetadataEditForm>
</template>
