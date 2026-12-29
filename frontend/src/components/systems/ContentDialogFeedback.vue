<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Whether the reader is offline or signed out. */
    readOnly?: boolean
    /** Non-field form failure messages to surface in one alert banner. */
    formErrors?: readonly string[]
  }>(),
  { readOnly: false, formErrors: () => [] },
)
</script>

<template>
  <p
    v-if="readOnly"
    data-test="dialog-read-only-notice"
    class="rounded-md bg-amber-500/15 px-3 py-2 text-xs text-amber-400"
  >
    You are offline or signed out. Your changes are kept in this window and have not been saved.
    Reconnect, then save.
  </p>
  <div
    v-if="formErrors.length > 0"
    role="alert"
    data-test="dialog-form-error"
    class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
  >
    <p v-for="(message, index) in formErrors" :key="index">{{ message }}</p>
  </div>
</template>
