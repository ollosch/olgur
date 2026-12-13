<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toast } from 'vue-sonner'
import { useSystemStore } from '@/stores/system'
import type { System, SystemConfig } from '@/types/domain'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from '@lucide/vue'

interface FormValues {
  name: string
  description: string
  cover_image: string
}

const route = useRoute()
const router = useRouter()
const systemStore = useSystemStore()

const systemId = computed(() => route.params.systemId as string)
const loading = ref(true)

const system = computed<System | null>(() =>
  systemStore.currentSystem?.id === systemId.value ? systemStore.currentSystem : null,
)

const canManage = computed(() => system.value?.permissions?.['system.manage'] ?? false)

const config = computed<SystemConfig>(
  () =>
    system.value?.config ?? {
      global_rule_numbers: false,
      sort_rules_by: 'sort_order',
      toc_depth: 1,
      proofread_threshold: 3,
      cover_image: null,
    },
)

const { defineField, handleSubmit, setErrors, errors, resetForm } = useForm<FormValues>({
  initialValues: { name: '', description: '', cover_image: '' },
})

const [name, nameAttrs] = defineField('name')
const [description, descriptionAttrs] = defineField('description')
const [coverImage, coverImageAttrs] = defineField('cover_image')

const imagePreview = computed(() => (coverImage.value ?? '').trim())

function fillForm(sys: System): void {
  resetForm({
    values: {
      name: sys.name,
      description: sys.description ?? '',
      cover_image: sys.config?.cover_image ?? '',
    },
  })
}

async function load(): Promise<void> {
  loading.value = true
  // This view lives outside the reader; end any session left by the previous
  // System so its background entry cannot block this one.
  if (systemStore.currentSystem?.id !== systemId.value) systemStore.cancelSystemEntry()
  await systemStore.enterSystem(systemId.value)

  const sys = systemStore.currentSystem
  if (sys) fillForm(sys)

  loading.value = false
}

onMounted(load)
watch(systemId, load)

const onSubmit = handleSubmit(async (values) => {
  const sys = system.value
  if (!sys) return

  const image = values.cover_image.trim()
  const current = config.value

  const result = await systemStore.updateSystem(systemId.value, {
    name: values.name,
    description: values.description,
    config: {
      global_rule_numbers: current.global_rule_numbers,
      sort_rules_by: current.sort_rules_by,
      toc_depth: current.toc_depth,
      proofread_threshold: current.proofread_threshold,
      cover_image: image === '' ? null : image,
    },
  })

  if (!result.ok) {
    setErrors(result.errors)
    toast.error('Could not save the system.')
    return
  }

  toast.success('System updated.')
  await router.push({ name: 'system-details', params: { systemId: systemId.value } })
})

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'system-details', params: { systemId: systemId.value } })
  }
}

function formError(key: string): string | undefined {
  return (errors.value as Record<string, string | undefined>)[key]
}
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b border-border px-6 py-3 flex items-center gap-3">
      <Button variant="ghost" size="icon" class="w-8 h-8" aria-label="Back" @click="goBack()">
        <ArrowLeft class="w-4 h-4" />
      </Button>
      <span class="text-foreground font-semibold text-sm flex-1 truncate">Edit System</span>
      <Button variant="ghost" size="sm" @click="goBack()">Cancel</Button>
    </header>

    <main class="max-w-lg mx-auto px-6 py-10">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div v-else-if="!system" data-test="not-found" class="text-muted-foreground text-sm">
        System not found.
      </div>

      <div v-else-if="!canManage" data-test="not-allowed" class="text-muted-foreground text-sm">
        You do not have permission to edit this system.
      </div>

      <Card v-else>
        <CardHeader>
          <CardTitle>Edit System</CardTitle>
          <CardDescription>
            Update this system's name, description and cover image.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form class="space-y-5" @submit.prevent="onSubmit">
            <div class="space-y-1.5">
              <label for="system-name" class="text-sm font-medium">Name</label>
              <Input
                id="system-name"
                v-model="name"
                v-bind="nameAttrs"
                data-test="system-name"
                type="text"
              />
              <p v-if="errors.name" class="text-destructive text-xs">{{ errors.name }}</p>
            </div>

            <div class="space-y-1.5">
              <label for="system-description" class="text-sm font-medium">Description</label>
              <Textarea
                id="system-description"
                v-model="description"
                v-bind="descriptionAttrs"
                data-test="system-description"
              />
              <p v-if="errors.description" class="text-destructive text-xs">
                {{ errors.description }}
              </p>
            </div>

            <div class="space-y-1.5">
              <label for="system-cover-image" class="text-sm font-medium">Image URL</label>
              <Input
                id="system-cover-image"
                v-model="coverImage"
                v-bind="coverImageAttrs"
                data-test="system-cover-image"
                type="url"
                inputmode="url"
                autocomplete="url"
                placeholder="https://example.com/cover.png"
              />
              <p v-if="formError('config.cover_image')" class="text-destructive text-xs">
                {{ formError('config.cover_image') }}
              </p>
              <img
                v-if="imagePreview"
                data-test="system-cover-preview"
                :src="imagePreview"
                :alt="`${system.name} cover preview`"
                class="mt-2 h-32 w-full rounded-md border border-border object-cover"
              />
            </div>

            <Button :disabled="systemStore.loading" type="submit" class="w-full">
              Save Changes
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  </div>
</template>
