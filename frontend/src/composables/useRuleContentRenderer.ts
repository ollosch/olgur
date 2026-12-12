import { inject, provide, toValue, type InjectionKey, type MaybeRefOrGetter } from 'vue'
import { renderContent, type RenderContentOptions } from '@/lib/renderContent'
import { useContentStore } from '@/stores/content'

type ModuleIdGetter = () => string | null | undefined

const ruleContentModuleKey: InjectionKey<ModuleIdGetter> = Symbol('rule-content-module')

/**
 * Make a Module's Rule-link context available to nested content renderers
 * (tables, SOP blocks, etc.). Comparison views may provide their own context.
 */
export function provideRuleRenderContext(
  moduleId: MaybeRefOrGetter<string | null | undefined>,
): void {
  provide(ruleContentModuleKey, () => toValue(moduleId) ?? null)
}

/**
 * Render Module content while resolving Rule links against both the source
 * Module and the current active set.
 */
export function useRuleContentRenderer() {
  const moduleId = inject(ruleContentModuleKey, () => null)
  let contentStore: ReturnType<typeof useContentStore> | null = null

  function render(content: string, options?: RenderContentOptions): string {
    const context = moduleId()

    if (context === null) return renderContent(content, options)

    contentStore ??= useContentStore()

    return renderContent(content, {
      ...options,
      ruleLinkState: contentStore.ruleReferenceState,
      ruleContext: context,
    })
  }

  return { render }
}
