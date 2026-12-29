import { describe, it, expect } from 'vitest'
import { indexEntryModuleLabel } from '@/lib/indexEntryDisplay'
import type { IndexEntry, Module } from '@/types/domain'

function makeEntry(id: string, moduleId: string, term = 'Fire'): IndexEntry {
  return {
    id,
    module_id: moduleId,
    parent_id: null,
    term,
    definition: 'Definition',
    notes: null,
    relations: null,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }
}

function makeModule(id: string, name: string): Module {
  return {
    id,
    system_id: 'sys1',
    slug: id,
    name,
    description: null,
    config: null,
    is_core: false,
    sort_order: 0,
    draft_revision: 0,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': false,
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

describe('indexEntryModuleLabel', () => {
  it('labels the source Module when a term appears in more than one Module', () => {
    const modules = new Map([
      ['core', makeModule('core', 'Core Rules')],
      ['exp', makeModule('exp', 'Arracourt')],
    ])
    const entries = [makeEntry('e1', 'core'), makeEntry('e2', 'exp')]

    expect(indexEntryModuleLabel(entries[0]!, entries, modules)).toBe('Core Rules')
    expect(indexEntryModuleLabel(entries[1]!, entries, modules)).toBe('Arracourt')
  })

  it('returns no label when every candidate is in the same Module', () => {
    const modules = new Map([['core', makeModule('core', 'Core Rules')]])
    const entries = [makeEntry('e1', 'core'), makeEntry('e2', 'core')]

    expect(indexEntryModuleLabel(entries[0]!, entries, modules)).toBeNull()
  })

  it('returns no label for a single candidate', () => {
    const modules = new Map([['core', makeModule('core', 'Core Rules')]])

    expect(indexEntryModuleLabel(makeEntry('e1', 'core'), [], modules)).toBeNull()
  })

  it('falls back to the Module id when the Module metadata is missing', () => {
    const entries = [makeEntry('e1', 'core'), makeEntry('e2', 'missing')]

    expect(indexEntryModuleLabel(entries[1]!, entries, new Map())).toBe('missing')
  })
})
