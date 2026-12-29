import { describe, expect, it } from 'vitest'
import {
  buildIndexEntryUpdateRequest,
  buildRuleAmendRequest,
  buildRuleUpdateRequest,
} from '@/lib/contentEditPayloads'

describe('buildRuleUpdateRequest', () => {
  it('always sends every rule field with an absent parent normalized to null', () => {
    const body = buildRuleUpdateRequest(
      { sort_order: 7 },
      {
        number: 'A.1',
        title: 'Ambush',
        content: 'First line\nSecond line',
      },
    )

    expect(body).toEqual({
      number: 'A.1',
      title: 'Ambush',
      content: 'First line\nSecond line',
      parent_id: null,
      sort_order: 7,
    })
  })

  it('keeps the selected parent and stored sort order', () => {
    const body = buildRuleUpdateRequest(
      { sort_order: 3 },
      {
        number: 'A.1.2',
        title: 'Child rule',
        content: 'Child content.',
        parent_id: 'rule-parent',
      },
    )

    expect(body).toEqual({
      number: 'A.1.2',
      title: 'Child rule',
      content: 'Child content.',
      parent_id: 'rule-parent',
      sort_order: 3,
    })
  })

  it('normalizes CRLF and bare CR line endings to canonical LF without emitting <br>', () => {
    const body = buildRuleUpdateRequest(
      { sort_order: 0 },
      {
        number: 'A.1',
        title: 'Ambush',
        content: 'First line\r\nSecond line\rThird line',
      },
    )

    expect(body.content).toBe('First line\nSecond line\nThird line')
    expect(body.content).not.toContain('<br>')
  })

  it('leaves literal <br> text in authored content untouched', () => {
    const body = buildRuleUpdateRequest(
      { sort_order: 0 },
      {
        number: 'A.1',
        title: 'Ambush',
        content: 'Legacy<br>markup',
      },
    )

    expect(body.content).toBe('Legacy<br>markup')
  })
})

describe('buildRuleAmendRequest', () => {
  it('builds the released Rule amendment body with its snapshot id and expected revision', () => {
    const body = buildRuleAmendRequest('snap-1', 3, 'Corrected content')

    expect(body).toEqual({
      entity_type: 'rule',
      entity_id: 'snap-1',
      expected_revision: 3,
      content: { content: 'Corrected content' },
    })
  })

  it('normalizes CRLF and bare CR line endings to canonical LF without emitting <br>', () => {
    const body = buildRuleAmendRequest('snap-1', 3, 'First\r\nSecond\rThird')

    expect(body.content).toEqual({ content: 'First\nSecond\nThird' })
    expect(body.content.content).not.toContain('<br>')
  })
})

describe('buildIndexEntryUpdateRequest', () => {
  it('always sends every index entry field with empty relations and null parent when absent', () => {
    const body = buildIndexEntryUpdateRequest({
      term: 'Ambush',
      definition: 'A surprise attack.',
    })

    expect(body).toEqual({
      parent_id: null,
      term: 'Ambush',
      definition: 'A surprise attack.',
      notes: '',
      relations: { rule_refs: [], see_also: [] },
    })
  })

  it('keeps notes, the selected parent, and both relation lists', () => {
    const body = buildIndexEntryUpdateRequest({
      term: 'Ambush',
      definition: 'A surprise attack.',
      notes: 'See also: Flanking.',
      parent_id: 'entry-parent',
      rule_refs: ['A.1', 'B.2'],
      see_also: ['Flanking'],
    })

    expect(body).toEqual({
      parent_id: 'entry-parent',
      term: 'Ambush',
      definition: 'A surprise attack.',
      notes: 'See also: Flanking.',
      relations: { rule_refs: ['A.1', 'B.2'], see_also: ['Flanking'] },
    })
  })
})
