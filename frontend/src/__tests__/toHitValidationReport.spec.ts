import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildToHitValidationReport } from '@/lib/asl/toHitValidationReport'
import { parseAslUnit } from '@/lib/asl/units'
import { makeVehicleContent, makeWeapon } from './helpers/aslUnitFixtures'
import type { NormalizedUnitContent } from '@/types/asl'
import type { GameDatum } from '@/types/domain'

function unitFromContent(content: NormalizedUnitContent) {
  const datum: GameDatum = {
    id: content.id,
    module_id: 'core',
    type: content.kind,
    slug: content.slug,
    name: content.name,
    content: content as unknown as Record<string, unknown>,
    created_at: '',
    updated_at: '',
  }
  const unit = parseAslUnit(datum)
  if (!unit) throw new Error(`expected unit ${content.id}`)
  return unit
}

describe('To Hit validation report builder', () => {
  it('computes coverage against the >95% target and separates conditional review units', () => {
    const clean = Array.from({ length: 24 }, (_, index) =>
      unitFromContent(
        makeVehicleContent({
          id: `clean-${index}`,
          name: `Clean Tank ${index}`,
          weapon: makeWeapon({ caliber_mm: 75, barrel: 'long' }),
        }),
      ),
    )
    const flagged = unitFromContent(
      makeVehicleContent({
        id: 'flagged',
        name: 'Flagged Tank',
        exceptions: [
          { subjects: ['weapon'], text: 'The MA may fire only within its rear VCA.' },
        ],
      }),
    )
    const conditional = unitFromContent(
      makeVehicleContent({
        id: 'conditional',
        name: 'Conditional Tank',
        exceptions: [{ subjects: ['movement'], text: 'May not use Bounding (First) Fire.' }],
      }),
    )
    const unusable = unitFromContent(
      makeVehicleContent({
        id: 'unusable',
        name: 'MG Only',
        weapon: makeWeapon({ kind: 'mg', caliber_mm: null, barrel: null }),
      }),
    )

    const report = buildToHitValidationReport([...clean, flagged, conditional, unusable], {
      generatedAt: '2026-12-28T00:00:00.000Z',
    })
    expect(report._meta.generated_at).toBe('2026-12-28T00:00:00.000Z')
    expect(report.summary).toMatchObject({
      usableGunUnits: 26,
      unitsWithNoUnmodeledApplicableException: 25,
      unitsWithUnmodeledApplicableException: 1,
      flaggedUnits: 1,
      conditionalReviewUnits: 1,
      meetsTarget: true,
    })
    expect(report.summary.coverage).toBeCloseTo(25 / 26, 10)
    expect(report.flaggedUnits.map((entry) => entry.id)).toEqual(['flagged'])
    expect(report.conditionalUnits.map((entry) => entry.id)).toEqual(['conditional'])
    expect(report.units).toHaveLength(26)
    expect(report.units.some((entry) => entry.id === 'unusable')).toBe(false)
    expect(report.flaggedUnits[0]?.unmodeledExceptions[0]?.text).toContain('rear VCA')
    expect(report._meta.methodology.regeneration).toContain(
      'build_to_hit_validation_report.ts',
    )
  })

  it('keeps local usable-Gun coverage above the >95% target and matches the local report', () => {
    const repoRoot = resolve(__dirname, '../../..')
    const vehiclePath = resolve(repoRoot, 'backend/data/asl/asl_vehicles.json')
    const ordnancePath = resolve(repoRoot, 'backend/data/asl/asl_ordnance.json')
    const reportPath = resolve(repoRoot, 'backend/data/asl/to_hit_validation_report.json')
    if (!existsSync(vehiclePath) || !existsSync(ordnancePath)) return
    const vehicles = JSON.parse(readFileSync(vehiclePath, 'utf8')) as NormalizedUnitContent[]
    const ordnance = JSON.parse(readFileSync(ordnancePath, 'utf8')) as NormalizedUnitContent[]
    const units = [...vehicles, ...ordnance].map(unitFromContent)
    const report = buildToHitValidationReport(units, {
      generatedAt: '2026-12-28T00:00:00.000Z',
    })
    expect(report.summary.usableGunUnits).toBeGreaterThan(0)
    expect(report.summary.coverage).toBeGreaterThan(0.95)
    expect(report.summary.meetsTarget).toBe(true)
    expect(report.summary.flaggedUnits).toBeLessThanOrEqual(
      Math.floor(report.summary.usableGunUnits * 0.05),
    )
    expect(report.summary.unitsWithUnmodeledApplicableException).toBe(
      report.flaggedUnits.length,
    )
    for (const entry of report.flaggedUnits) {
      expect(entry.unmodeledExceptions.length).toBeGreaterThan(0)
      expect(entry.reviewNeeded).toBe(true)
    }
    if (!existsSync(reportPath)) return
    const generated = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      summary: { usableGunUnits: number; coverage: number; meetsTarget: boolean }
    }
    expect(generated.summary.usableGunUnits).toBe(report.summary.usableGunUnits)
    expect(generated.summary.coverage).toBeCloseTo(report.summary.coverage, 10)
    expect(generated.summary.meetsTarget).toBe(true)
  })
})
