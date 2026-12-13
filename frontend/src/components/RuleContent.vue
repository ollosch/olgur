<script lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import { useRuleContentRenderer } from '@/composables/useRuleContentRenderer'

/**
 * Renders Module content through the Rule-link render seam.
 *
 * The caller supplies the content and its owning Module; the component resolves
 * the link state, binds the `data-rule-context` the delegation layer reads, and
 * renders the sanitized HTML. There is no resolver option and no separate
 * context attribute to keep in sync.
 */
export default defineComponent({
  name: 'RuleContent',
  inheritAttrs: false,
  props: {
    content: { type: String, required: true },
    /**
     * Owning Module id for Rule links. Omit to inherit the nearest provided
     * render context, or pass `null` for content with no Module owner.
     */
    moduleId: { type: String as PropType<string | null>, default: undefined },
    block: { type: Boolean, default: false },
    acronymPopups: { type: Boolean, default: true },
    /**
     * Root element tag. Inline content (titles, labels) defaults to `span`;
     * block content needs a block element such as `div` or `p`.
     */
    as: { type: String, default: 'span' },
  },
  setup(props, { attrs }) {
    const { render } = useRuleContentRenderer()

    const rendered = computed(() =>
      render(props.content, props.moduleId, {
        block: props.block,
        acronymPopups: props.acronymPopups,
      }),
    )

    return () =>
      h(props.as, {
        ...attrs,
        'data-rule-context': rendered.value.ruleContext ?? undefined,
        innerHTML: rendered.value.html,
      })
  },
})
</script>
