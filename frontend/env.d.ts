/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_COOKIE_URL?: string
  readonly VITE_APP_DEBUG?: string
  readonly VITE_REGISTRATION_ENABLED?: string
  readonly VITEST?: boolean
}

declare module 'markdown-it-sup' {
  import type MarkdownIt from 'markdown-it'

  const plugin: MarkdownIt.PluginSimple
  export default plugin
}
