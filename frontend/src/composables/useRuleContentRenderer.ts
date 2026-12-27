import { renderContent, type RuleImageContext } from '@/lib/renderContent'
import { useContentStore } from '@/stores/content'
import { useSystemStore } from '@/stores/system'

/** Options that affect the rendered Markdown, not the Rule-link contract. */
export interface RuleContentRenderOptions {
  /** Render as block Markdown (paragraphs, lists, headings). Defaults to inline. */
  block?: boolean
  /** Render `{{A:…}}` acronym terms as popup triggers. Defaults to true. */
  acronymPopups?: boolean
}

export interface RenderedRuleContent {
  /** Sanitized HTML, safe to bind with `v-html`. */
  html: string
  /**
   * The owning Module context the Rule-link delegation layer reads. `null` when
   * the content has no Module owner; bind it as `data-rule-context` alongside
   * `html` so links and their scope can never disagree.
   */
  ruleContext: string | null
}

/**
 * Render content and resolve its Rule links in one call.
 *
 * The owning Module id is the only Rule-link input a caller supplies: the
 * renderer looks up the link state itself and returns the same Module id as the
 * context the delegation layer reads. There is no way to pair a resolver with a
 * different Module, and no way to omit one half of the pair.
 *
 * Passing no Module still renders plain Markdown for labels and titles; a Rule
 * link in unowned content resolves without a Module context instead of
 * defaulting to `active`.
 */
export function useRuleContentRenderer() {
  const contentStore = useContentStore()
  const systemStore = useSystemStore()

  function imageContextFor(moduleId: string | null): RuleImageContext | undefined {
    const systemSlug = systemStore.currentSystem?.slug
    if (!moduleId || !systemSlug) return undefined

    const module = systemStore.modules.find((candidate) => candidate.id === moduleId)
    if (!module) return undefined

    return { systemSlug, moduleSlug: module.slug }
  }

  function render(
    content: string,
    moduleId?: string | null,
    options?: RuleContentRenderOptions,
  ): RenderedRuleContent {
    const context = moduleId ?? null
    const imageContext = imageContextFor(context)

    return {
      html: renderContent(content, {
        ...options,
        ruleLinkState: contentStore.ruleReferenceState,
        ruleModuleSlug: contentStore.ruleModuleSlug,
        ...(context ? { ruleContext: context } : {}),
        ...(imageContext ? { imageContext } : {}),
      }),
      ruleContext: context ?? null,
    }
  }

  return { render }
}
