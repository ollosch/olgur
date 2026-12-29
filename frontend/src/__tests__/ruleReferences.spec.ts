import { describe, it, expect } from 'vitest'
import {
  displayRuleReference,
  formatRuleReference,
  parseRuleRange,
  parseRuleReference,
  ruleReferenceContent,
} from '@/lib/ruleReferences'
import type { Module, Rule } from '@/types/domain'

function makeModule(id: string, slug = id): Module {
  return {
    id,
    system_id: 'sys1',
    slug,
    name: `Module ${id}`,
    description: null,
    config: null,
    is_core: false,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': true,
      'content.view_released': false,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeRule(moduleId: string, number: string): Rule {
  return {
    id: `${moduleId}-${number}`,
    module_id: moduleId,
    number,
    title: 'Rule',
    content: '',
    sort_order: 0,
    parent_id: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

describe('parseRuleReference', () => {
  it('leaves bare references untouched', () => {
    expect(parseRuleReference('1.2')).toEqual({ number: '1.2' })
  })

  it('splits a module-slug prefix from the number', () => {
    expect(parseRuleReference('o:O.5.1')).toEqual({ moduleSlug: 'o', number: 'O.5.1' })
  })

  it('trims the reference, slug, number, and label and treats an empty label as absent', () => {
    expect(parseRuleReference('  o : O.5.1 #  Label  ')).toEqual({
      moduleSlug: 'o',
      number: 'O.5.1',
      label: 'Label',
    })
    expect(parseRuleReference('1.2#   ')).toEqual({ number: '1.2' })
  })

  it('strips a label from resolution metadata without affecting qualifier parsing', () => {
    expect(parseRuleReference('core:3.4#See rule')).toEqual({
      moduleSlug: 'core',
      number: '3.4',
      label: 'See rule',
    })
  })
})

describe('parseRuleRange', () => {
  it('returns null for a single reference', () => {
    expect(parseRuleRange('1.2')).toBeNull()
    expect(parseRuleRange('o:O.5.1')).toBeNull()
  })

  it('splits a bare range', () => {
    expect(parseRuleRange('1.2-1.5')).toEqual({ from: '1.2', to: '1.5' })
  })

  it('applies a prefix on the range to both bare endpoints', () => {
    expect(parseRuleRange('o:O.5.1-O.5.3')).toEqual({
      from: 'o:O.5.1',
      to: 'o:O.5.3',
    })
  })

  it('keeps prefixes already present on an endpoint and trims endpoints and label', () => {
    expect(parseRuleRange('  o :  O.5.1 - O.5.3  # Range label  ')).toEqual({
      from: 'o:O.5.1',
      to: 'o:O.5.3',
    })
  })

  it('keeps an explicit endpoint qualifier distinct from the whole-range prefix', () => {
    expect(parseRuleRange('o:O.5.1-exp:E.1')).toEqual({
      from: 'o:O.5.1',
      to: 'exp:E.1',
    })
  })

  it('does not mistake a hyphenated slug for a range', () => {
    expect(parseRuleRange('red-barricades:O.5.1')).toBeNull()
  })
})

describe('displayRuleReference', () => {
  it('strips the module prefix from a single reference', () => {
    expect(displayRuleReference('o:O.5.1')).toBe('O.5.1')
  })

  it('strips the module prefix from both range endpoints', () => {
    expect(displayRuleReference('o:O.5.1-O.5.3')).toBe('O.5.1-O.5.3')
  })

  it('strips prefixes from each endpoint of a mixed-module range', () => {
    expect(displayRuleReference('o:O.5.1-exp:E.1')).toBe('O.5.1-E.1')
  })
})

describe('ruleReferenceContent', () => {
  it('keeps a bare reference as both the navigation ref and label', () => {
    expect(ruleReferenceContent('1.2')).toBe('{{L:1.2#1.2}}')
  })

  it('keeps the stored qualified ref for navigation and strips the prefix from the label', () => {
    expect(ruleReferenceContent('o:O.5.1')).toBe('{{L:o:O.5.1#O.5.1}}')
  })

  it('strips the prefix from both range endpoints in the label only', () => {
    expect(ruleReferenceContent('o:O.5.1-O.5.3')).toBe('{{L:o:O.5.1-O.5.3#O.5.1-O.5.3}}')
  })
})

describe('formatRuleReference', () => {
  it('stores a bare number on global rule-number systems', () => {
    const rule = makeRule('o', 'O.5.1')
    expect(
      formatRuleReference(rule, {
        globalRuleNumbers: true,
        entryModuleId: 'core',
        module: makeModule('o'),
      }),
    ).toBe('O.5.1')
  })

  it('keeps same-module references bare on non-global systems', () => {
    const rule = makeRule('core', '1.2')
    expect(
      formatRuleReference(rule, {
        globalRuleNumbers: false,
        entryModuleId: 'core',
        module: makeModule('core'),
      }),
    ).toBe('1.2')
  })

  it('qualifies another module reference with its slug on non-global systems', () => {
    const rule = makeRule('o', 'O.5.1')
    expect(
      formatRuleReference(rule, {
        globalRuleNumbers: false,
        entryModuleId: 'core',
        module: makeModule('o'),
      }),
    ).toBe('o:O.5.1')
  })

  it('qualifies a reference to the core module with the reserved core qualifier', () => {
    const rule = makeRule('bcs', '3.1')
    expect(
      formatRuleReference(rule, {
        globalRuleNumbers: false,
        entryModuleId: 'arracourt',
        module: { ...makeModule('bcs'), is_core: true },
      }),
    ).toBe('core:3.1')
  })
})
