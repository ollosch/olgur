/**
 * Pure function — converts rule content with moustache tokens to sanitized HTML.
 * Uses data-rule-number on links so the parent container's event delegation handles
 * hover popups and click navigation without any per-link Vue listeners.
 *
 * Rule links resolve either in the owning module (bare `{{L:1.2}}`) or in an
 * explicitly named module (`{{L:core:3.4}}`). The owning module context is carried
 * on the rendered container as a `data-rule-context` attribute, so the document-level
 * delegation resolves bare links against the content's own module.
 *
 * Text is interpreted strictly as Markdown. Raw HTML is not enabled: any HTML
 * tags in stored text are escaped and shown literally, so authors can spot
 * leftover markup. Generated token markup is still sanitized with DOMPurify as
 * defence-in-depth.
 *
 * Custom non-HTML tokens: `[color:name]…[/color]`, `[u]…[/u]`,
 * `[o]…[/o]`, and `[ex]…[/ex]`. The legacy `<ex>…</ex>` form is kept for
 * existing content. Block directives use `:::` containers, e.g.
 * `::: list marker=diamond` or `::: list marker=check`.
 */

import MarkdownIt from 'markdown-it'
import sup from 'markdown-it-sup'
import DOMPurify from 'dompurify'
import { API_BASE_URL } from '@/lib/apiConfig'
import { markdownDirectives } from '@/lib/markdownDirectives'
import {
  parseRuleReference,
  type RuleLinkContext,
  type RuleLinkState,
  type RuleLinkStateResolver,
} from '@/lib/ruleReferences'

/** Owning System and Module slugs used to build media image URLs. */
export interface MediaImageContext {
  systemSlug: string
  moduleSlug: string
}

/** Media categories served by the generic per-system image endpoint. */
export type MediaImageCategory = 'rules' | 'units' | 'tables'

/** Minimal Module shape needed to resolve a media context. */
export interface MediaImageModule {
  id: string
  slug: string
}

/**
 * Resolve the owning System/Module media context from the current System slug,
 * available Modules, and a Module id. Returns undefined when any part is absent.
 */
export function mediaImageContextFor(
  systemSlug: string | null | undefined,
  modules: readonly MediaImageModule[],
  moduleId: string | null | undefined,
): MediaImageContext | undefined {
  if (!systemSlug || !moduleId) return undefined
  const module = modules.find((candidate) => candidate.id === moduleId)
  if (!module) return undefined
  return { systemSlug, moduleSlug: module.slug }
}

/**
 * Build a media image URL from the owning System/Module context and the
 * generic per-system endpoint. Returns null without complete context so callers
 * can hide the image instead of emitting a broken/hardcoded path.
 */
export function mediaImageUrl(
  context: MediaImageContext | undefined,
  category: MediaImageCategory,
  filename: string,
): string | null {
  if (!context?.systemSlug || !context.moduleSlug || filename.trim() === '') return null

  return `${API_BASE_URL}/images/${encodeURIComponent(context.systemSlug)}/${encodeURIComponent(context.moduleSlug)}/${category}/${encodeURIComponent(filename)}`
}

const PLAIN_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeNumericEntity(match: string, code: number): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return match
  if (code >= 0xd800 && code <= 0xdfff) return match
  return String.fromCodePoint(code)
}

function decodePlainEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string): string =>
      decodeNumericEntity(match, Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (match, decimal: string): string =>
      decodeNumericEntity(match, Number.parseInt(decimal, 10)),
    )
    .replace(
      /&([a-zA-Z]+);/g,
      (match, name: string): string => PLAIN_ENTITIES[name.toLowerCase()] ?? match,
    )
}

/**
 * Convert stored Rule/Tool markup into plain display text for labels such as
 * closed picker inputs: unwrap color/format tokens, strip HTML tags and rule
 * tokens, and collapse whitespace. Option rows should keep rendering through
 * the safe RuleContent component.
 */
export function plainRuleContentText(content: string): string {
  if (content === '') return ''
  const stripped = content
    .replace(/\{\{A:([^}]*)\}\}/g, '$1')
    .replace(/\{\{I:[^}]*\}\}/g, ' ')
    .replace(/\{\{L:[^}]*\}\}?/g, ' ')
    .replace(/\[\/?color(?::[a-zA-Z]+)?\]/gi, '')
    .replace(/\[\/?(?:u|o|ex)\]/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\{\{[A-Z]:[^}]*\}\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return decodePlainEntities(stripped)
}

export interface RenderContentOptions {
  acronymPopups?: boolean
  /**
   * Render as block Markdown (paragraphs, lists, headings). Defaults to inline
   * Markdown, which is safe inside headings, table cells, and labels.
   */
  block?: boolean
  /** Owning System and Module slugs for `{{I:…}}` Rule images. */
  imageContext?: MediaImageContext
  /** Collapse example blocks behind a disclosure. */
  collapseExamples?: boolean
  /** Render Rule image tokens as images. Defaults to true. */
  showImages?: boolean
  /** Classify rendered Rule links so inactive and broken targets are visible. */
  ruleLinkState?: RuleLinkStateResolver
  /** Map a link's module qualifier to the slug shown in its default label. */
  ruleModuleSlug?: (slug: string) => string
  /** Owning module id for bare local-number links in this content. */
  ruleContext?: string
}

export type RuleLinkModifiers = RuleLinkContext
export type { RuleLinkState }

const RULE_LINK_CLASS =
  'underline decoration-dotted cursor-pointer text-primary font-medium hover:text-primary/80 transition-colors'
const RULE_LINK_INACTIVE_CLASS =
  'underline decoration-dashed cursor-pointer text-primary/70 font-medium hover:text-primary transition-colors'
const RULE_LINK_DISABLED_CLASS =
  'underline decoration-dotted decoration-muted-foreground/40 text-muted-foreground/60 font-medium cursor-not-allowed'

const markdown = new MarkdownIt({
  html: false,
  linkify: false,
  breaks: true,
  typographer: false,
})
  .use(sup)
  .use(markdownDirectives)

/**
 * Whitelisted `[color:name]…[/color]` values. Each maps to a static Tailwind
 * class so the value is never interpolated into a style or arbitrary class.
 */
const COLOR_CLASSES: Record<string, string> = {
  red: 'text-red-400',
  orange: 'text-orange-400',
  amber: 'text-amber-400',
  yellow: 'text-yellow-400',
  lime: 'text-lime-400',
  green: 'text-green-400',
  emerald: 'text-emerald-400',
  teal: 'text-teal-400',
  cyan: 'text-cyan-400',
  sky: 'text-sky-400',
  blue: 'text-blue-400',
  indigo: 'text-indigo-400',
  violet: 'text-violet-400',
  purple: 'text-purple-400',
  fuchsia: 'text-fuchsia-400',
  pink: 'text-pink-400',
  rose: 'text-rose-400',
  gray: 'text-gray-400',
  muted: 'text-muted-foreground',
}

const ALLOWED_TAGS = [
  'p',
  'br',
  'div',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'del',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'a',
  'span',
  'img',
  'hr',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col',
  'sub',
  'sup',
  'details',
  'summary',
]

const ALLOWED_ATTR = [
  'href',
  'src',
  'alt',
  'class',
  'title',
  'target',
  'rel',
  'colspan',
  'rowspan',
  'data-rule-number',
  'data-rule-range',
  'data-rule-module',
  'data-rule-state',
  'data-rule-disabled',
  'data-acronym-term',
  'aria-disabled',
  'tabindex',
]

const SANITIZE_CONFIG = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math'],
  FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onmouseenter'],
}

export function renderContent(content: string, options?: RenderContentOptions): string {
  if (content === '') return ''

  const { source, tokens } = extractTokens(content, options, 0)
  const rendered = options?.block ? markdown.render(source) : markdown.renderInline(source)

  return DOMPurify.sanitize(restoreTokens(rendered, tokens), SANITIZE_CONFIG)
}

/**
 * Replace every custom construct with an inert placeholder before Markdown
 * parsing. The generated HTML is stashed and restored after parsing so the
 * Markdown renderer cannot mangle token labels or escape our markup.
 */
function extractTokens(
  content: string,
  options: RenderContentOptions | undefined,
  depth: number,
): { source: string; tokens: string[] } {
  const tokens: string[] = []
  const stash = (html: string): string => {
    const index = tokens.length
    tokens.push(html)
    return `\uE000OLGUR${index}\uE001`
  }

  let source = content

  // [ex]…[/ex] — block examples. May contain lists, tables, and inline tokens.
  source = source.replace(
    /(?<!\\)\[ex\]([\s\S]*?)(?<!\\)\[\/ex\]/gi,
    (match: string, inner: string): string => {
      if (depth > 5) return match
      const innerHtml = renderBlockFragment(inner, options, depth + 1)
      if (options?.collapseExamples) {
        return stash(
          `<details class="example-block"><summary class="example-label">EX:</summary>${innerHtml}</details>`,
        )
      }
      return stash(`<div class="example-block">${prefixExampleLabel(innerHtml)}</div>`)
    },
  )

  // [u]…[/u] — underline.
  source = source.replace(
    /(?<!\\)\[u\]([\s\S]*?)(?<!\\)\[\/u\]/gi,
    (match: string, inner: string): string => {
      if (depth > 5) return match
      return stash(`<u>${renderInlineFragment(inner, options, depth + 1)}</u>`)
    },
  )

  // [o]…[/o] — overline.
  source = source.replace(
    /(?<!\\)\[o\]([\s\S]*?)(?<!\\)\[\/o\]/gi,
    (match: string, inner: string): string => {
      if (depth > 5) return match
      return stash(
        `<span class="rule-overline">${renderInlineFragment(inner, options, depth + 1)}</span>`,
      )
    },
  )

  // [color:red]…[/color] — whitelisted colors only.
  source = source.replace(
    /\[color:([a-zA-Z]+)\]([\s\S]*?)\[\/color\]/gi,
    (match: string, name: string, inner: string): string => {
      const className = COLOR_CLASSES[name.toLowerCase()]
      if (!className || depth > 5) return match
      const innerHtml = renderInlineFragment(inner, options, depth + 1)
      return stash(`<span class="${className}">${innerHtml}</span>`)
    },
  )

  // <ex>…</ex> — example blocks.
  source = source.replace(/<ex>([\s\S]*?)<\/ex>/gi, (_match: string, inner: string): string => {
    const innerHtml = renderInlineFragment(inner.trim(), options, depth + 1)
    if (options?.collapseExamples) {
      return stash(
        `<details class="example-block"><summary class="example-label">EX:</summary>${innerHtml}</details>`,
      )
    }
    return stash(`<span class="example-block">EX: ${innerHtml}</span>`)
  })

  // {{I:key}} — rule images. Without owning System/Module context there is no
  // safe URL to derive, so the key renders as plain text instead of a broken
  // image or a hardcoded System path.
  source = source.replace(/\{\{I:([^}]+)\}\}/g, (_match: string, key: string): string => {
    if (options?.showImages === false) return stash('')
    const src = mediaImageUrl(options?.imageContext, 'rules', `${key}.png`)
    if (!src) return escapeHtml(key)
    return stash(
      `<img src="${escapeHtml(src)}" alt="${escapeHtml(key)}" class="rule-image float-left mr-2" />`,
    )
  })

  // {{A:TERM}} and {{L:…}}.
  source = source.replace(
    /\{\{([A-Z]):([^}]+)\}\}/g,
    (match: string, prefix: string, key: string): string => {
      if (prefix === 'A') {
        if (options?.acronymPopups === false) return escapeHtml(key)
        return stash(
          `<span data-acronym-term="${escapeHtml(key)}" class="underline decoration-dotted cursor-help text-primary/80">${escapeHtml(key)}</span>`,
        )
      }
      if (prefix === 'L') return stash(renderRuleLink(key, options))
      return match
    },
  )

  return { source, tokens }
}

function renderInlineFragment(
  content: string,
  options: RenderContentOptions | undefined,
  depth: number,
): string {
  const { source, tokens } = extractTokens(content, options, depth)
  return restoreTokens(markdown.renderInline(source), tokens)
}

function renderBlockFragment(
  content: string,
  options: RenderContentOptions | undefined,
  depth: number,
): string {
  const { source, tokens } = extractTokens(dedent(content).trim(), options, depth)
  return restoreTokens(markdown.render(source), tokens)
}

function prefixExampleLabel(html: string): string {
  const label = '<span class="example-label">EX:</span> '
  return html.startsWith('<p>') ? html.replace(/^<p>/, `<p>${label}`) : `${label}${html}`
}

/**
 * Remove the list-item indentation from a block fragment. `[ex]` blocks are
 * often indented inside a list item; Markdown would otherwise treat the whole
 * body as an indented code block.
 */
function dedent(content: string): string {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const indents = lines
    .filter((line) => line.trim() !== '')
    .map((line) => line.match(/^[ \t]*/)?.[0].length ?? 0)
  if (indents.length === 0) return content
  const min = Math.min(...indents)
  if (min === 0) return content
  return lines
    .map((line) => line.slice(Math.min(min, line.match(/^[ \t]*/)?.[0].length ?? 0)))
    .join('\n')
}

function restoreTokens(html: string, tokens: string[]): string {
  let restored = html
  for (const [index, token] of tokens.entries()) {
    restored = restored.split(`\uE000OLGUR${index}\uE001`).join(token)
  }
  return restored
}

/**
 * Render a `{{L:...}}` token's key into a rule link.
 *
 * The key may be a bare number (`1.2`), a number with a custom label
 * (`1.2#Label`), a module-qualified number (`core:3.4`), a range
 * (`1.2-1.4`), or a module-qualified range (`core:1.2-1.4`).
 */
function renderRuleLink(key: string, options?: RenderContentOptions): string {
  const parsed = parseRuleReference(key)
  const numOrRange = parsed.number
  const label = parsed.label ?? null

  if (parsed.moduleSlug) {
    const slug = parsed.moduleSlug
    const displaySlug = options?.ruleModuleSlug?.(slug) ?? slug
    const display = label ?? `${displaySlug}:${numOrRange}`
    return ruleLinkElement(numOrRange, display, { moduleSlug: slug }, options)
  }

  return ruleLinkElement(numOrRange, label ?? numOrRange, {}, options)
}

function ruleLinkElement(
  numOrRange: string,
  display: string,
  modifiers: RuleLinkModifiers,
  options?: RenderContentOptions,
): string {
  const modAttr = modifiers.moduleSlug
    ? ` data-rule-module="${escapeHtml(modifiers.moduleSlug)}"`
    : ''
  const context: RuleLinkContext = {
    ...modifiers,
    ...(options?.ruleContext ? { moduleId: options.ruleContext } : {}),
  }
  const stateReference = modifiers.moduleSlug
    ? `${modifiers.moduleSlug}:${numOrRange}`
    : numOrRange
  const state = options?.ruleLinkState?.(stateReference, context) ?? 'active'
  const disabled = state === 'unavailable' || state === 'error' || state === 'ambiguous'
  const classes =
    state === 'inactive'
      ? RULE_LINK_INACTIVE_CLASS
      : disabled
        ? RULE_LINK_DISABLED_CLASS
        : RULE_LINK_CLASS
  const stateAttr = ` data-rule-state="${state}"`
  const disabledAttr = disabled
    ? ' data-rule-disabled="true" aria-disabled="true" tabindex="-1"'
    : ''
  const titles = {
    unavailable: 'Rule not available.',
    error: 'Content failed to load.',
    ambiguous: 'Rule number is ambiguous across Modules.',
  } as const
  const titleAttr = disabled ? ` title="${titles[state as keyof typeof titles]}"` : ''

  if (numOrRange.includes('-')) {
    return `<a data-rule-range="${escapeHtml(numOrRange)}"${modAttr}${stateAttr}${disabledAttr}${titleAttr} class="${classes}">${escapeHtml(display)}</a>`
  }

  return `<a data-rule-number="${escapeHtml(numOrRange)}"${modAttr}${stateAttr}${disabledAttr}${titleAttr} class="${classes}">${escapeHtml(display)}</a>`
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
