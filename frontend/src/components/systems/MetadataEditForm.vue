<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toast } from 'vue-sonner'
import type { ApiResult } from '@/lib/http'
import type { MetadataFormConfig, MetadataFormValues } from './metadataForm'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from '@lucide/vue'

const props = defineProps<{
  loading: boolean
  notFound: boolean
  allowed: boolean
  systemId: string
  initialValues: MetadataFormValues
  saving?: boolean
  config: MetadataFormConfig
  save: (values: MetadataFormValues) => Promise<ApiResult<unknown>>
}>()

const router = useRouter()

const { defineField, handleSubmit, setErrors, errors, resetForm } = useForm<MetadataFormValues>({
  initialValues: props.initialValues,
})

watch(
  () => props.initialValues,
  (values) => resetForm({ values }),
  { immediate: true },
)

const [nameValue, nameAttrs] = defineField('name')
const [descriptionValue, descriptionAttrs] = defineField('description')
const [coverImage, coverImageAttrs] = defineField('cover_image')

const imagePreview = computed(() => (coverImage.value ?? '').trim())

const onSubmit = handleSubmit(async (values) => {
  const result = await props.save(values)

  if (!result.ok) {
    setErrors(result.errors)
    toast.error(props.config.errorMessage)
    return
  }

  toast.success(props.config.successMessage)
  await router.push({ name: 'system-details', params: { systemId: props.systemId } })
})

function goBack(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push({ name: 'system-details', params: { systemId: props.systemId } })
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
      <span class="text-foreground font-semibold text-sm flex-1 truncate">{{ config.title }}</span>
      <Button variant="ghost" size="sm" @click="goBack()">Cancel</Button>
    </header>

    <main class="max-w-lg mx-auto px-6 py-10">
      <div v-if="loading" class="text-muted-foreground text-sm">Loading...</div>

      <div v-else-if="notFound" data-test="not-found" class="text-muted-foreground text-sm">
        {{ config.notFoundMessage }}
      </div>

      <div v-else-if="!allowed" data-test="not-allowed" class="text-muted-foreground text-sm">
        {{ config.notAllowedMessage }}
      </div>

      <Card v-else>
        <CardHeader>
          <CardTitle>{{ config.title }}</CardTitle>
          <CardDescription>
            {{ config.description }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form class="space-y-5" @submit.prevent="onSubmit">
            <div class="space-y-1.5">
              <label :for="`${config.testPrefix}-name`" class="text-sm font-medium">Name</label>
              <Input
                :id="`${config.testPrefix}-name`"
                v-model="nameValue"
                v-bind="nameAttrs"
                :data-test="`${config.testPrefix}-name`"
                type="text"
              />
              <p v-if="errors.name" class="text-destructive text-xs">{{ errors.name }}</p>
            </div>

            <div class="space-y-1.5">
              <label :for="`${config.testPrefix}-description`" class="text-sm font-medium">
                Description
              </label>
              <Textarea
                :id="`${config.testPrefix}-description`"
                v-model="descriptionValue"
                v-bind="descriptionAttrs"
                :data-test="`${config.testPrefix}-description`"
              />
              <p v-if="errors.description" class="text-destructive text-xs">
                {{ errors.description }}
              </p>
            </div>

            <div class="space-y-1.5">
              <label :for="`${config.testPrefix}-cover-image`" class="text-sm font-medium">
                Image URL
              </label>
              <Input
                :id="`${config.testPrefix}-cover-image`"
                v-model="coverImage"
                v-bind="coverImageAttrs"
                :data-test="`${config.testPrefix}-cover-image`"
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
                :data-test="`${config.testPrefix}-cover-preview`"
                :src="imagePreview"
                :alt="`${config.entityName} cover preview`"
                class="mt-2 h-32 w-full rounded-md border border-border object-cover"
              />
            </div>

            <slot />

            <Button :disabled="saving" type="submit" class="w-full">Save Changes</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  </div>
</template>
