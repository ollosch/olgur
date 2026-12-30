import { describe, it, expect } from 'vitest'
import { indexEntryModuleLabel } from '@/lib/indexEntryDisplay'
import {
  makeIndexEntry as sharedIndexEntry,
  makeModule as sharedModule,
} from './helpers/fakeContentSource'
import type { IndexEntry, Module } from '@/types/domain'

function makeEntry(id: string, moduleId: string, term = 'Fire'): IndexEntry {
  return sharedIndexEntry(id, { module_id: moduleId, term })
}

function makeModule(id: string, name: string): Module {
  return sharedModule({ id, systemId: 'sys1', name, isCore: false })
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
