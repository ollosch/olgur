import { describe, expect, it } from 'vitest'
import {
  classifyExceptionsForToHit,
  unmodeledExceptionWarning,
} from '@/lib/asl/toHitExceptions'
import type { AslException } from '@/types/asl'

function exception(
  subjects: AslException['subjects'],
  text = 'Unit exception text.',
): AslException {
  return { subjects, text }
}

describe('To Hit exception classification helper', () => {
  it('ignores exceptions for fields outside the To Hit calculation', () => {
    const findings = classifyExceptionsForToHit([
      exception(['rf'], 'RF is 1.4 in 1941.'),
      exception(['dates'], 'Dates are 7/43-5/45.'),
      exception(['size'], 'Target size is +1.'),
      exception(['to_kill'], 'Make two To Kill DR.'),
      exception(['armor'], 'Turret is treated as unarmored.'),
      exception(['smoke_dispensers'], 'Smoke discharger places smoke.'),
      exception(['secondary_weapon'], 'BMG may fire in the VCA.'),
      exception(['towing'], 'May be towed only by a wagon.'),
      exception(['other'], 'Radio is fitted after 11/41.'),
    ])
    expect(findings).toHaveLength(9)
    expect(findings.every((finding) => finding.disposition === 'not-applicable')).toBe(true)
  })

  it('marks relevant unit exceptions as unmodeled for the active calculation', () => {
    const findings = classifyExceptionsForToHit([
      exception(['range'], 'Maximum Range for To Hit purposes is 16 hexes.'),
      exception(['weapon'], 'The MA may fire only through its rear VCA.'),
      exception(['features'], 'Special firing rule applies.'),
      exception(['ammo'], 'Requires an Ammo Vehicle to fire at all.'),
      exception(['general'], 'Extra +1 TH DRM at moving targets.'),
    ])
    expect(findings.map((finding) => finding.disposition)).toEqual([
      'unmodeled',
      'unmodeled',
      'unmodeled',
      'unmodeled',
      'unmodeled',
    ])
    expect(unmodeledExceptionWarning(findings[0]!)).toContain('Maximum Range')
    expect(unmodeledExceptionWarning(findings[0]!)).toContain('range')
  })

  it('recognises TH-colour and gyrostabilizer exceptions represented by canonical fields', () => {
    const modeled = classifyExceptionsForToHit(
      [
        exception(['general'], 'Always use red To Hit numbers despite Italian MA.'),
        exception(['features'], 'May have a functioning gyrostabilizer.'),
        exception(['features'], 'Air Bursts are NA for this mortar.'),
        exception(['features'], 'This gun may not use Target Acquisition.'),
        exception(['ammo'], 'APCR depletion is 4 and available in 1944.'),
      ],
      {
        thColorOverride: 'red',
        effectiveThColor: 'red',
        features: { gyrostabilizer: true, airBurstsNa: true, acqNa: true },
        ammoTypes: ['APCR'],
      },
    )
    expect(modeled.map((finding) => finding.disposition)).toEqual([
      'modeled',
      'modeled',
      'modeled',
      'modeled',
      'modeled',
    ])

    const unmodeled = classifyExceptionsForToHit(
      [
        exception(['general'], 'Always use red To Hit numbers despite Italian MA.'),
        exception(['features'], 'May have a functioning gyrostabilizer.'),
        exception(['features'], 'Air Bursts are NA for this mortar.'),
      ],
      {
        thColorOverride: 'black',
        effectiveThColor: 'black',
        features: {},
      },
    )
    expect(unmodeled.map((finding) => finding.disposition)).toEqual([
      'unmodeled',
      'unmodeled',
      'unmodeled',
    ])
  })

  it('applies movement exceptions only when movement/firing-status context is active', () => {
    const ex = [exception(['movement'], 'May not use Bounding (First) Fire.')]
    expect(
      classifyExceptionsForToHit(ex, {
        conditions: { firingStatus: 'normal', targetMoving: false },
      })[0]?.disposition,
    ).toBe('not-applicable')
    expect(
      classifyExceptionsForToHit(ex, {
        conditions: { firingStatus: 'bounding-fire' },
      })[0]?.disposition,
    ).toBe('unmodeled')
    expect(
      classifyExceptionsForToHit(ex, {
        conditions: { firingStatus: 'normal', targetMoving: true },
      })[0]?.disposition,
    ).toBe('unmodeled')
    expect(
      classifyExceptionsForToHit(ex, { potentialMovementExceptions: true })[0]
        ?.disposition,
    ).toBe('unmodeled')
  })

  it('applies max-range and moving-target exceptions only when the active shot matches', () => {
    const maxRange = [
      exception(['range'], 'Maximum Range for To Hit purposes is 16 hexes.'),
    ]
    expect(classifyExceptionsForToHit(maxRange, { range: 5 })[0]?.disposition).toBe(
      'not-applicable',
    )
    expect(classifyExceptionsForToHit(maxRange, { range: 20 })[0]?.disposition).toBe(
      'unmodeled',
    )

    const movingTarget = [
      exception(['general'], 'Receives +1 TH DRM when firing at a moving/Motion target.'),
    ]
    expect(
      classifyExceptionsForToHit(movingTarget, {
        conditions: { targetMoving: false, firingStatus: 'normal' },
      })[0]?.disposition,
    ).toBe('not-applicable')
    expect(
      classifyExceptionsForToHit(movingTarget, {
        conditions: { targetMoving: true },
      })[0]?.disposition,
    ).toBe('unmodeled')
  })

  it('models MG/ATR main armament exceptions handled by the engine', () => {
    const findings = classifyExceptionsForToHit(
      [exception(['weapon'], 'This ATR/MG uses the black TH# unless captured.')],
      { weaponKind: 'latw' },
    )
    expect(findings[0]?.disposition).toBe('modeled')
  })
})
