import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TablePicker from '@/tools/table/components/TablePicker.vue'
import { mediaImageUrl, plainRuleContentText, renderContent } from '@/lib/renderContent'
import { API_BASE_URL } from '@/lib/apiConfig'
import { makeGameDatum } from './helpers/fakeContentSource'

describe('renderContent', () => {
  it('returns empty string for empty input', () => {
    expect(renderContent('')).toBe('')
  })

  // ── Rule links {{L:...}} ────────────────────────────────────────────────────

  describe('rule links {{L:...}}', () => {
    it('renders a plain rule number link with data-rule-number attribute', () => {
      const html = renderContent('{{L:1.2}}')
      expect(html).toContain('data-rule-number="1.2"')
      expect(html).toContain('>1.2<')
    })

    it('renders a labeled rule link using the custom label as link text', () => {
      const html = renderContent('{{L:1.2#Custom label}}')
      expect(html).toContain('data-rule-number="1.2"')
      expect(html).toContain('>Custom label<')
      expect(html).not.toContain('#Custom')
    })

    it('renders a rule range link with data-rule-range attribute', () => {
      const html = renderContent('{{L:1.2-1.4}}')
      expect(html).toContain('data-rule-range="1.2-1.4"')
      expect(html).toContain('>1.2-1.4<')
    })

    it('renders a module-qualified link with data-rule-module and split number', () => {
      const html = renderContent('{{L:core:3.4}}')
      expect(html).toContain('data-rule-number="3.4"')
      expect(html).toContain('data-rule-module="core"')
      expect(html).toContain('>core:3.4<')
    })

    it('renders a module-qualified link with the resolved display slug', () => {
      const html = renderContent('{{L:core:3.4}}', {
        ruleModuleSlug: (slug) => (slug === 'core' ? 'bcs' : slug),
      })
      expect(html).toContain('data-rule-number="3.4"')
      expect(html).toContain('data-rule-module="core"')
      expect(html).toContain('>bcs:3.4<')
    })

    it('renders a labeled module-qualified link using the custom label', () => {
      const html = renderContent('{{L:core:3.4#See rule}}')
      expect(html).toContain('data-rule-number="3.4"')
      expect(html).toContain('data-rule-module="core"')
      expect(html).toContain('>See rule<')
    })

    it('renders a module-qualified range link', () => {
      const html = renderContent('{{L:core:1.2-1.4}}')
      expect(html).toContain('data-rule-range="1.2-1.4"')
      expect(html).toContain('data-rule-module="core"')
    })

    it('renders bare links without a per-link module context', () => {
      const html = renderContent('{{L:1.2}}')
      expect(html).toContain('data-rule-number="1.2"')
      expect(html).not.toContain('data-rule-context')
      expect(html).not.toContain('data-rule-module')
    })

    it('trims references and labels and treats an empty label as absent', () => {
      const html = renderContent('{{L:  core : 3.4 # See rule }}')
      expect(html).toContain('data-rule-number="3.4"')
      expect(html).toContain('data-rule-module="core"')
      expect(html).toContain('>See rule<')

      const noLabel = renderContent('{{L:1.2#   }}')
      expect(noLabel).toContain('data-rule-number="1.2"')
      expect(noLabel).toContain('>1.2<')
    })

    it('normalizes range endpoints and resolves state from the full qualified reference', () => {
      const calls: Array<{ ref: string; context: unknown }> = []
      const html = renderContent('{{L: o : O.5.1 - O.5.3 # Range }}', {
        ruleLinkState: (ref, context) => {
          calls.push({ ref, context })
          return 'active'
        },
        ruleContext: 'core',
      })

      expect(html).toContain('data-rule-range="O.5.1-O.5.3"')
      expect(html).toContain('data-rule-module="o"')
      expect(html).toContain('>Range<')
      expect(calls).toEqual([{ ref: 'o:O.5.1-O.5.3', context: { moduleSlug: 'o', moduleId: 'core' } }])
    })

    it('does not treat a hyphenated module slug as a range', () => {
      const html = renderContent('{{L:red-barricades:O.5.1}}')
      expect(html).toContain('data-rule-number="O.5.1"')
      expect(html).toContain('data-rule-module="red-barricades"')
      expect(html).not.toContain('data-rule-range')
    })
  })

  // ── Acronym tokens {{A:...}} ────────────────────────────────────────────────

  describe('acronym tokens {{A:...}}', () => {
    it('renders a span with data-acronym-term attribute', () => {
      const html = renderContent('{{A:TERM}}')
      expect(html).toContain('data-acronym-term="TERM"')
      expect(html).toMatch(/<span[^>]*>TERM<\/span>/)
    })

    it('renders plain text when acronymPopups is false', () => {
      expect(renderContent('{{A:TERM}}', { acronymPopups: false })).toBe('TERM')
    })
  })

  // ── Image tokens {{I:...}} ──────────────────────────────────────────────────

  describe('image tokens {{I:...}}', () => {
    it('renders an img element pointing to the generic media endpoint from the image context', () => {
      const html = renderContent('{{I:battle-mat}}', {
        imageContext: { systemSlug: 'asl', moduleSlug: 'core' },
      })
      expect(html).toContain('<img')
      expect(html).toContain('/api/images/asl/core/rules/battle-mat.png')
      expect(html).toContain('alt="battle-mat"')
    })

    it('encodes image keys and path segments in the url', () => {
      const html = renderContent('{{I:A 1/2}}', {
        imageContext: { systemSlug: 'zbs', moduleSlug: 'north_africa_41' },
      })
      expect(html).toContain('/api/images/zbs/north_africa_41/rules/A%201%2F2.png')
    })

    it('renders unowned image tokens as plain text instead of a broken image', () => {
      const html = renderContent('{{I:battle-mat}}')
      expect(html).not.toContain('<img')
      expect(html).not.toContain('/images/')
      expect(html).toContain('battle-mat')
    })

    it('renders plain text when the image context has empty slugs', () => {
      const html = renderContent('{{I:battle-mat}}', {
        imageContext: { systemSlug: '', moduleSlug: '' },
      })
      expect(html).not.toContain('<img')
      expect(html).toContain('battle-mat')
    })

    it('builds unit counter image URLs through the shared media helper', () => {
      expect(
        mediaImageUrl({ systemSlug: 'asl', moduleSlug: 'core' }, 'units', 'german_pzkpfw_ib.png'),
      ).toMatch(/\/api\/images\/asl\/core\/units\/german_pzkpfw_ib\.png$/)
      expect(mediaImageUrl(undefined, 'units', 'german_pzkpfw_ib.png')).toBeNull()
      expect(mediaImageUrl({ systemSlug: 'asl', moduleSlug: 'core' }, 'units', '')).toBeNull()
    })

    it('uses the shared API base URL for media image URLs', () => {
      expect(
        mediaImageUrl({ systemSlug: 'asl', moduleSlug: 'core' }, 'rules', 'battle-mat.png'),
      ).toBe(`${API_BASE_URL}/images/asl/core/rules/battle-mat.png`)

      const html = renderContent('{{I:battle-mat}}', {
        imageContext: { systemSlug: 'asl', moduleSlug: 'core' },
      })
      expect(html).toContain(`src="${API_BASE_URL}/images/asl/core/rules/battle-mat.png"`)
    })

    it('hides rule images when showImages is false', () => {
      const html = renderContent('Before {{I:battle-mat}} after', {
        imageContext: { systemSlug: 'asl', moduleSlug: 'core' },
        showImages: false,
      })
      expect(html).not.toContain('<img')
      expect(html).not.toContain('battle-mat')
      expect(html).toContain('Before')
      expect(html).toContain('after')
    })
  })

  // ── Example blocks [example]...[/example] ─────────────────────────────────

  describe('example blocks [example]...[/example]', () => {
    it('renders an example block with the EX: label', () => {
      const html = renderContent('[example]Roll 2d6[/example]')
      expect(html).toContain('class="example-block"')
      expect(html).toContain('EX:')
      expect(html).toContain('Roll 2d6')
    })

    it('collapses examples behind a disclosure when collapseExamples is true', () => {
      const inline = renderContent('[example]Roll 2d6[/example]', { collapseExamples: true })
      expect(inline).toContain('<details')
      expect(inline).toMatch(/<summary[^>]*>EX:<\/summary>/)
      expect(inline).toContain('Roll 2d6')

      const block = renderContent('[example]See [u]this[/u].[/example]', {
        block: true,
        collapseExamples: true,
      })
      expect(block).toContain('<details')
      expect(block).toMatch(/<summary[^>]*>EX:<\/summary>/)
      expect(block).toContain('<u>this</u>')
    })
  })

  // ── Unknown token prefix ────────────────────────────────────────────────────

  describe('unknown token prefix', () => {
    it('renders an unknown token type as escaped plain text', () => {
      const html = renderContent('{{Z:foo}}')
      expect(html).toContain('{{Z:foo}}')
    })
  })

  // ── Multiple tokens ─────────────────────────────────────────────────────────

  it('resolves multiple different tokens within a single string', () => {
    const html = renderContent('See {{L:1.2}} about {{A:TERM}}.')
    expect(html).toContain('data-rule-number="1.2"')
    expect(html).toContain('data-acronym-term="TERM"')
    expect(html).toContain('See ')
    expect(html).toContain(' about ')
  })
})

// ── Directive lists ::: ──────────────────────────────────────────────────────

describe('directive lists', () => {
  it('renders a diamond list directive', () => {
    const html = renderContent('::: list marker=diamond\n- First\n- Second\n:::', {
      block: true,
    })

    expect(html).toMatch(/<ul[^>]*>/)
    expect(html).toContain('rule-list--diamond')
    expect(html).toContain('<li>First</li>')
    expect(html).toContain('<li>Second</li>')
    expect(html).not.toContain(':::')
  })

  it('renders a check list directive', () => {
    const html = renderContent('::: list marker=check\n- Must do this\n:::', {
      block: true,
    })

    expect(html).toMatch(/<ul[^>]*>/)
    expect(html).toContain('rule-list--check')
    expect(html).toContain('<li>Must do this</li>')
  })

  it('defaults to diamonds and keeps nested markdown', () => {
    const html = renderContent('::: list\n- **Bold** item\n  - Nested\n:::', {
      block: true,
    })

    expect(html).toContain('rule-list--diamond')
    expect(html).toContain('<strong>Bold</strong>')
    expect(html).toContain('Nested')
  })

  it('leaves unknown directives as literal text', () => {
    const html = renderContent('::: unknown\n- Item\n:::', { block: true })

    expect(html).not.toContain('directive')
    expect(html).toContain('::: unknown')
  })

  it('is ignored in inline mode', () => {
    const html = renderContent('::: list marker=diamond\n- Item\n:::')

    expect(html).not.toContain('rule-list')
  })
})

describe('renderContent security and markdown', () => {
  it('escapes script tags into visible text', () => {
    const html = renderContent('<script>alert(1)</script>')
    expect(html).not.toContain('<script')
    expect(html).toContain('&lt;script&gt;')
  })

  it('escapes raw HTML so event handlers are inert', () => {
    const html = renderContent('<img src="x" onerror="alert(1)">')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  it('escapes svg payloads into visible text', () => {
    const html = renderContent('<svg onload="alert(1)"><circle /></svg>')
    expect(html).not.toContain('<svg')
    expect(html).toContain('&lt;svg')
  })

  it('does not produce a javascript: link from markdown', () => {
    const html = renderContent('[click](javascript:alert(1))')
    expect(html).not.toMatch(/<a[^>]+href=/)
  })

  it('escapes payloads nested inside example blocks', () => {
    const html = renderContent('[example]<img src="x" onerror="alert(1)">[/example]')
    expect(html).toContain('EX:')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })

  it('renders inline markdown emphasis', () => {
    const html = renderContent('This is **bold** and *italic*.')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>italic</em>')
  })

  it('renders block markdown only when block mode is requested', () => {
    expect(renderContent('## Heading')).not.toContain('<h2>')
    expect(renderContent('## Heading', { block: true })).toContain('<h2>Heading</h2>')
  })

  it('renders whitelisted color tags without allowing arbitrary styles', () => {
    const html = renderContent('[color:red]red text[/color]')
    expect(html).toContain('class="text-red-400"')
    expect(html).toContain('red text')
    expect(html).not.toContain('style=')
  })

  it('leaves unknown color names as plain text', () => {
    const html = renderContent('[color:url(javascript:alert(1))]x[/color]')
    expect(html).not.toContain('style=')
    expect(html).not.toContain('<span')
  })

  it('escapes HTML in token labels', () => {
    const html = renderContent('{{L:1.2#<img src=x onerror=alert(1)>}}')
    expect(html).not.toContain('<img')
    expect(html).not.toMatch(/<[^>]+onerror/i)
  })

  it('preserves delegation data attributes through sanitization', () => {
    const html = renderContent('{{L:1.2}} {{A:TERM}}')
    expect(html).toContain('data-rule-number="1.2"')
    expect(html).toContain('data-acronym-term="TERM"')
  })
})

describe('renderContent extended Markdown', () => {
  it('renders underscore emphasis', () => {
    const html = renderContent('This is __bold__ and _italic_.')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<em>italic</em>')
  })

  it('renders canonical Markdown newlines as line breaks', () => {
    const inline = renderContent('Fast\n__medium__ tank.')
    expect(inline).toContain('<br>')
    expect(inline).toContain('<strong>medium</strong>')

    const block = renderContent('Line one\nLine two\n\nNext paragraph.', { block: true })
    expect(block).toContain('<br>')
    expect(block).toContain('<p>Line one<br>\nLine two</p>')
  })

  it('renders caret superscript, including escaped spaces', () => {
    expect(renderContent('^1^')).toContain('<sup>1</sup>')
    expect(renderContent('^3\\ 4^')).toContain('<sup>3 4</sup>')
  })

  it('renders [u] as underline', () => {
    expect(renderContent('[u]75[/u]')).toContain('<u>75</u>')
  })

  it('renders [o] as overline', () => {
    const html = renderContent('[o]75[/o]')
    expect(html).toContain('class="rule-overline"')
    expect(html).toContain('75')
  })

  it('renders [example] as a block example with nested tokens', () => {
    const html = renderContent('[example]See [u]this[/u] and __that__.[/example]', { block: true })
    expect(html).toContain('EX:')
    expect(html).toContain('<u>this</u>')
    expect(html).toContain('<strong>that</strong>')
  })

  it('renders block Markdown inside [example]', () => {
    const html = renderContent('[example]\n- one\n- two\n[/example]', { block: true })
    expect(html).toContain('<ul>')
    expect(html).toContain('<li>one</li>')
  })

  it('renders nested tables inside [example]', () => {
    const html = renderContent('[example]\n| a | b |\n| --- | --- |\n| 1 | 2 |\n[/example]', {
      block: true,
    })
    expect(html).toContain('<table>')
    expect(html).toContain('<td>1</td>')
  })

  it('dedents [example] inside a list item', () => {
    const content = '- item\n\n  [example]\n  example block\n  [/example]'
    const html = renderContent(content, { block: true })
    expect(html).not.toContain('<pre>')
    expect(html).not.toContain('<code>')
  })

  it('renders GFM pipe tables', () => {
    const html = renderContent('| a | b |\n| --- | --- |\n| 1 | 2 |', { block: true })
    expect(html).toContain('<table>')
    expect(html).toContain('<th>a</th>')
    expect(html).toContain('<td>1</td>')
  })

  it('leaves escaped [example] text literal', () => {
    const html = renderContent('\\[example\\]not an example\\[/example\\]', { block: true })
    expect(html).not.toContain('<details')
    expect(html).not.toContain('example-block')
    expect(html).toContain('[example]')
  })

  it('leaves unmatched or malformed [example] syntax literal', () => {
    const unclosed = renderContent('[example]no closing tag', { block: true })
    expect(unclosed).not.toContain('<details')
    expect(unclosed).not.toContain('example-block')
    expect(unclosed).toContain('[example]no closing tag')

    const strayClose = renderContent('stray [/example] tag', { block: true })
    expect(strayClose).not.toContain('example-block')
    expect(strayClose).toContain('[/example]')

    const malformed = renderContent('[example]bad[/example', { block: true })
    expect(malformed).not.toContain('example-block')
    expect(malformed).toContain('[example]bad[/example')
  })
})

describe('plainRuleContentText tokens', () => {
  it('strips example and inline format tokens', () => {
    expect(plainRuleContentText('[example]See [u]this[/u] and [o]over[/o][/example]')).toBe(
      'See this and over',
    )
  })

  it('collapses canonical newlines into plain display spacing', () => {
    expect(plainRuleContentText('First line\nSecond line')).toBe('First line Second line')
  })
})

describe('plainRuleContentText numeric entities', () => {
  it('decodes valid decimal and hexadecimal numeric entities', () => {
    expect(plainRuleContentText('&#65;&#x42;&#x1F600;')).toBe('AB😀')
    expect(plainRuleContentText('&#x00043;&#x10FFFF;')).toBe('C\u{10FFFF}')
  })

  it('leaves out-of-range decimal and hexadecimal entities literal without throwing', () => {
    expect(plainRuleContentText('A &#1114112; B')).toBe('A &#1114112; B')
    expect(plainRuleContentText('A &#x110000; B')).toBe('A &#x110000; B')
    expect(plainRuleContentText('A &#X110000; B')).toBe('A &#X110000; B')
  })

  it('leaves surrogate decimal and hexadecimal entities literal without throwing', () => {
    expect(plainRuleContentText('&#xD800; &#55296; &#xDFFF; &#57343;')).toBe(
      '&#xD800; &#55296; &#xDFFF; &#57343;',
    )
  })

  it('leaves huge numeric digit strings literal without throwing', () => {
    const hugeDecimal = '9'.repeat(400)
    const hugeHex = 'F'.repeat(400)
    const value = `&#${hugeDecimal}; &#x${hugeHex};`
    expect(plainRuleContentText(value)).toBe(value)
  })

  it('decodes zero and control code points as valid scalar values', () => {
    expect(plainRuleContentText('A&#0;B')).toBe('A\0B')
    expect(plainRuleContentText('A&#x9;B')).toBe('A\tB')
    expect(plainRuleContentText('A&#x1F;B')).toBe('A\x1FB')
  })

  it('keeps named entities decoding and leaves unknown names literal', () => {
    expect(plainRuleContentText('&amp; &lt; &gt; &quot; &apos; &nbsp;')).toBe('& < > " \'  ')
    expect(plainRuleContentText('&unknown;')).toBe('&unknown;')
  })

  it('shows invalid numeric entities literally in the closed TablePicker label without throwing', () => {
    const table = makeGameDatum('table-invalid-entity', {
      type: 'table',
      slug: 'invalid-entity',
      name: 'Bad &#1114112; and &#x110000; label',
    })
    const wrapper = mount(TablePicker, {
      props: {
        modelValue: table.id,
        tables: [table],
        selectedTable: table,
      },
    })

    expect(wrapper.text()).not.toContain('RangeError')
    expect(
      (wrapper.find('[data-test="table-picker-input"]').element as HTMLInputElement).value,
    ).toBe('Bad &#1114112; and &#x110000; label')
  })
})
