<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSystemStore } from '@/stores/system'
import { useContentStore } from '@/stores/content'
import { useNonReaderEntryStore } from '@/stores/nonReaderEntry'
import MetadataEditForm from '@/components/systems/MetadataEditForm.vue'
import ModuleProofreadingReset from '@/components/systems/ModuleProofreadingReset.vue'
import {
  emptyMetadataFormValues,
  type MetadataFormConfig,
  type MetadataFormValues,
} from '@/components/systems/metadataForm'
import type { ApiResult } from '@/lib/http'
import type { Module } from '@/types/domain'

const route = useRoute()
const systemStore = useSystemStore()
const contentStore = useContentStore()
const nonReaderEntry = useNonReaderEntryStore()

const systemId = computed(() => route.params.systemId as string)
const moduleId = computed(() => route.params.moduleId as string)

const loading = ref(true)
const formValues = ref<MetadataFormValues>(emptyMetadataFormValues())

const module = computed<Module | null>(
  () => systemStore.modulesBySystem[systemId.value]?.find((m) => m.id === moduleId.value) ?? null,
)

const canEdit = computed(() =>
  module.value ? contentStore.canManageModule(module.value.id) : false,
)

const canResetProofreading = computed(
  () =>
    systemStore.currentSystem?.id === systemId.value &&
    systemStore.canManageSystem(systemStore.currentSystem),
)

const formConfig = computed<MetadataFormConfig>(() => ({
  title: 'Edit Module',
  description: "Update this module's name, description and cover image.",
  testPrefix: 'module',
  entityName: module.value?.name ?? '',
  notFoundMessage: 'Module not found.',
  notAllowedMessage: 'You do not have permission to edit this module.',
  successMessage: 'Module updated.',
  errorMessage: 'Could not save the module.',
}))

function moduleCoverImage(mod: Module): string {
  const image = mod.config?.['cover_image']
  return typeof image === 'string' ? image : ''
}

function fillForm(mod: Module): void {
  formValues.value = {
    name: mod.name,
    description: mod.description ?? '',
    cover_image: moduleCoverImage(mod),
  }
}

async function load(): Promise<void> {
  loading.value = true
  await nonReaderEntry.enter(systemId.value, { reload: true })

  const mod = module.value
  if (mod) fillForm(mod)

  loading.value = false
}

onMounted(load)
watch([systemId, moduleId], load)

async function save(values: MetadataFormValues): Promise<ApiResult<unknown>> {
  const mod = module.value
  if (!mod) return { ok: false, errors: {} }

  const image = values.cover_image.trim()

  return systemStore.updateModule(systemId.value, moduleId.value, {
    name: values.name,
    description: values.description,
    config: {
      ...mod.config,
      cover_image: image === '' ? null : image,
    },
    sort_order: mod.sort_order,
  })
}
</script>

<template>
  <MetadataEditForm
    :loading="loading"
    :not-found="!module"
    :allowed="canEdit"
    :system-id="systemId"
    :initial-values="formValues"
    :saving="systemStore.loading"
    :config="formConfig"
    :save="save"
  />

  <div v-if="module && canResetProofreading" class="max-w-lg mx-auto px-6 pb-10">
    <ModuleProofreadingReset
      :system-id="systemId"
      :module-id="module.id"
      :module-name="module.name"
    />
  </div>
</template>
