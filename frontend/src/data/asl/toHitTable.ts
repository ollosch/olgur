import type {
  AslAmmo,
  AslBarrel,
  AslTargetType,
  AslToHitGunType,
  AslWeaponKind,
} from '@/types/asl'

/**
 * ASL C3–C6 To Hit Table — tracked static system-tool data.
 *
 * Provenance: transcribed from `backend/data/asl/PDF/chapter_c_tables.pdf`
 * (page 2, C3–C6 and legend), previously held in
 * `backend/resources/tables/asl/to-hit.yaml`. The YAML source and its imported
 * GameDatum table were removed because the To Hit table is now system-tool
 * code; generic reference tables (`ambush.yaml`, `ift.yaml`) remain on the
 * YAML/compiler/generic Table path.
 *
 * Engine values and citations are structured. Display labels/value text remain
 * display-only and are never parsed for calculation semantics.
 */

export interface ToHitRangeBand {
  readonly columnId: string
  readonly label: string
  readonly min: number
  readonly max: number | null
}

export interface ToHitC3Cell {
  readonly black: number | null
  readonly red: number | null
}

export interface ToHitC3Row {
  readonly id: AslTargetType
  readonly label: string
  readonly cells: readonly ToHitC3Cell[]
  readonly ruleRefs: readonly string[]
  readonly noteRefs: readonly string[]
}

export type ToHitC4Trigger =
  | {
      readonly kind: 'barrel'
      readonly barrel: Exclude<AslBarrel, null>
      readonly weaponKind: AslWeaponKind
      readonly minRangeExclusive: number
    }
  | {
      readonly kind: 'ammo'
      readonly ammo: readonly AslAmmo[]
    }
  | {
      readonly kind: 'maxCaliber'
      readonly maxCaliberMm: number
    }

export interface ToHitC4TriggerRule {
  readonly rowId: string
  readonly trigger: ToHitC4Trigger
}

export interface ToHitC4Row {
  readonly id: string
  readonly label: string
  readonly values: readonly number[]
  readonly ruleRefs: readonly string[]
  readonly noteRefs: readonly string[]
}

export interface ToHitEntryBase {
  readonly id: string
  readonly source: 'C5' | 'C6'
  /** Lettered case id, or null for the printed "other" modifiers in C5/C6. */
  readonly caseId: string | null
  readonly label: string
  /** Display-only breakdown value text; engine values come from structured fields. */
  readonly valueText: string
  readonly ruleRefs: readonly string[]
  /** Table-note ids applicable to this entry (e.g. `na-sw`, `hull-hit`). */
  readonly noteRefs: readonly string[]
}

export interface ToHitFixedEntry extends ToHitEntryBase {
  readonly kind: 'fixed'
  readonly amount: number
  readonly perUnit?: boolean
  readonly detail?: string
  readonly noteText?: string
  readonly detailRuleRef?: string
}

export interface ToHitTwoTierEntry extends ToHitEntryBase {
  readonly kind: 'twoTier'
  readonly values: { readonly first: number; readonly second: number }
  readonly alternateDetail: string | null
}

export interface ToHitCaseAFirstHexspineEntry extends ToHitEntryBase {
  readonly kind: 'caseAFirstHexspine'
  readonly gunTypeValues: Readonly<Record<AslToHitGunType, number>>
  readonly terrainMultiplier: number
  readonly terrainDetail: string
}

export interface ToHitCaseAAdditionalHexspineEntry extends ToHitEntryBase {
  readonly kind: 'caseAAdditionalHexspine'
  readonly perHexspine: number
  readonly terrainMultiplier: number
  readonly terrainDetail: string
}

export interface ToHitCaseCBoundingFirerEntry extends ToHitEntryBase {
  readonly kind: 'caseCBoundingFirer'
  /** Entry providing the Case B base value for Case C/C1/C2. */
  readonly baseCaseEntryId: string
  readonly stabilizedIncrement: number
  readonly gunTypeIncrements: Readonly<Record<AslToHitGunType, number>>
}

export interface ToHitSubcaseEntry extends ToHitEntryBase {
  readonly kind: 'subcase'
  readonly baseCase: 'C' | 'J'
  readonly increment: number
}

export interface ToHitCaseC4MotionFireEntry extends ToHitEntryBase {
  readonly kind: 'caseC4MotionFire'
  readonly stabilizedIncrement: number
  readonly stabilizedDetail: string
  readonly unstabilized: {
    readonly mode: 'doubleLowerDr'
    readonly drm: number
    readonly detail: string
    readonly warning: string
  }
}

export interface ToHitCaseLPointBlankEntry extends ToHitEntryBase {
  readonly kind: 'caseLPointBlank'
  readonly oneHex: { readonly amount: number; readonly detail: string }
  readonly twoHex: { readonly amount: number; readonly detail: string }
}

export interface ToHitCaseNAcquiredEntry extends ToHitEntryBase {
  readonly kind: 'caseNAcquired'
  readonly levels: { readonly '-1': number; readonly '-2': number }
  readonly minCaliberMm: number
}

export interface ToHitCasePTargetSizeEntry extends ToHitEntryBase {
  readonly kind: 'casePTargetSize'
  readonly bounds: { readonly min: number; readonly max: number }
}

export interface ToHitInputDrivenEntry extends ToHitEntryBase {
  readonly kind: 'inputDriven'
  readonly input: 'tem' | 'hindrance'
}

export type ToHitTableEntry =
  | ToHitFixedEntry
  | ToHitTwoTierEntry
  | ToHitCaseAFirstHexspineEntry
  | ToHitCaseAAdditionalHexspineEntry
  | ToHitCaseCBoundingFirerEntry
  | ToHitSubcaseEntry
  | ToHitCaseC4MotionFireEntry
  | ToHitCaseLPointBlankEntry
  | ToHitCaseNAcquiredEntry
  | ToHitCasePTargetSizeEntry
  | ToHitInputDrivenEntry

export interface ToHitRuleMeta {
  readonly basicThRuleRef: string
  readonly areaTargetTypeRuleRef: string
  readonly capturedRuleRef: string
  readonly buttonedUpRuleRef: string
  readonly deliberateImmobilizationNoteRuleRef: string
  readonly caseGMaxRange: number
  readonly caseNMinCaliberMm: number
  readonly pointBlankOneHexRange: number
  readonly pointBlankTwoHexRange: number
}

export interface ToHitTableData {
  readonly meta: ToHitRuleMeta
  readonly notes: Readonly<Record<string, string>>
  readonly c3: {
    readonly rangeBands: readonly ToHitRangeBand[]
    readonly rows: readonly ToHitC3Row[]
  }
  readonly c4: {
    readonly rangeBands: readonly ToHitRangeBand[]
    readonly triggers: readonly ToHitC4TriggerRule[]
    readonly rows: readonly ToHitC4Row[]
  }
  readonly entries: readonly ToHitTableEntry[]
}

export const TO_HIT_RANGE_BANDS: readonly ToHitRangeBand[] = [
  { columnId: 'range-0-6', label: '0-6', min: 0, max: 6 },
  { columnId: 'range-7-12', label: '7-12', min: 7, max: 12 },
  { columnId: 'range-13-18', label: '13-18', min: 13, max: 18 },
  { columnId: 'range-19-24', label: '19-24', min: 19, max: 24 },
  { columnId: 'range-25-30', label: '25-30', min: 25, max: 30 },
  { columnId: 'range-31-36', label: '31-36', min: 31, max: 36 },
  { columnId: 'range-37-42', label: '37-42', min: 37, max: 42 },
  { columnId: 'range-43-48', label: '43-48', min: 43, max: 48 },
  { columnId: 'range-49-54', label: '49-54', min: 49, max: 54 },
  { columnId: 'range-over-54', label: '> 54', min: 55, max: null },
]

export const TO_HIT_RULE_META: ToHitRuleMeta = {
  basicThRuleRef: 'C.3.3',
  areaTargetTypeRuleRef: 'C.3.3',
  capturedRuleRef: 'C.5.8',
  buttonedUpRuleRef: 'C.5.9',
  deliberateImmobilizationNoteRuleRef: 'C.5.7.2',
  caseGMaxRange: 6,
  caseNMinCaliberMm: 20,
  pointBlankOneHexRange: 1,
  pointBlankTwoHexRange: 2,
}

export const TO_HIT_TABLE: ToHitTableData = {
  meta: TO_HIT_RULE_META,
  notes: {
    'na-area': 'NA when using Area Target Type.',
    aerial: 'Applicable to Aerial Attack.',
    latw: 'Applicable to LATW even if using own To Hit Table.',
    'atr-mg-black': 'ATR/MG counters use Black TH# unless captured.',
    'hull-hit': 'Hull Hit Required.',
    'na-non-mortar-sw': 'NA to non-mortar SW.',
    'na-sw': 'NA to SW.',
    'area-red-only': 'The Area Target Type has only red Basic TH#.',
  },
  c3: {
    rangeBands: TO_HIT_RANGE_BANDS,
    rows: [
      {
        id: 'vehicle',
        label: 'Vehicle',
        ruleRefs: ['C.3.3'],
        noteRefs: ['atr-mg-black'],
        cells: [
          { black: 10, red: 10 },
          { black: 9, red: 8 },
          { black: 8, red: 7 },
          { black: 7, red: 6 },
          { black: 6, red: 5 },
          { black: 6, red: 4 },
          { black: 5, red: 3 },
          { black: 4, red: 2 },
          { black: 3, red: 1 },
          { black: 2, red: 0 },
        ],
      },
      {
        id: 'infantry',
        label: 'Infantry (Other)',
        ruleRefs: ['C.3.3'],
        noteRefs: [],
        cells: [
          { black: 8, red: 8 },
          { black: 7, red: 6 },
          { black: 6, red: 5 },
          { black: 5, red: 4 },
          { black: 4, red: 3 },
          { black: 3, red: 2 },
          { black: 2, red: 1 },
          { black: 1, red: 0 },
          { black: 0, red: -1 },
          { black: -1, red: -2 },
        ],
      },
      {
        id: 'area',
        label: 'Area (Mortar, SMOKE)',
        ruleRefs: ['C.3.3'],
        noteRefs: [],
        cells: [
          { black: null, red: 7 },
          { black: null, red: 7 },
          { black: null, red: 8 },
          { black: null, red: 8 },
          { black: null, red: 7 },
          { black: null, red: 7 },
          { black: null, red: 6 },
          { black: null, red: 6 },
          { black: null, red: 5 },
          { black: null, red: 5 },
        ],
      },
    ],
  },
  c4: {
    rangeBands: TO_HIT_RANGE_BANDS,
    triggers: [
      {
        rowId: 'barrel-short',
        trigger: { kind: 'barrel', barrel: 'short', weaponKind: 'gun', minRangeExclusive: 12 },
      },
      {
        rowId: 'barrel-long',
        trigger: { kind: 'barrel', barrel: 'long', weaponKind: 'gun', minRangeExclusive: 12 },
      },
      {
        rowId: 'barrel-extra-long',
        trigger: {
          kind: 'barrel',
          barrel: 'extraLong',
          weaponKind: 'gun',
          minRangeExclusive: 12,
        },
      },
      {
        rowId: 'ammo-apds-apcr',
        trigger: { kind: 'ammo', ammo: ['APCR', 'APDS'] },
      },
      {
        rowId: 'smoke',
        trigger: { kind: 'ammo', ammo: ['SMOKE'] },
      },
      {
        rowId: 'caliber-57mm',
        trigger: { kind: 'maxCaliber', maxCaliberMm: 57 },
      },
      {
        rowId: 'caliber-40mm',
        trigger: { kind: 'maxCaliber', maxCaliberMm: 40 },
      },
    ],
    rows: [
      {
        id: 'barrel-short',
        label: '* Weapon',
        values: [0, 0, -1, -1, -1, -1, -1, -1, -1, -1],
        ruleRefs: ['C.4.1.1'],
        noteRefs: [],
      },
      {
        id: 'barrel-long',
        label: 'L Weapon',
        values: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1],
        ruleRefs: ['C.4.1.2'],
        noteRefs: [],
      },
      {
        id: 'barrel-extra-long',
        label: 'LL Weapon',
        values: [0, 0, 1, 1, 2, 2, 2, 2, 2, 2],
        ruleRefs: ['C.4.1.3'],
        noteRefs: [],
      },
      {
        id: 'ammo-apds-apcr',
        label: 'APDS/APCR',
        values: [0, 0, -1, -1, -2, -2, -3, -3, -4, -4],
        ruleRefs: ['C.4.3'],
        noteRefs: [],
      },
      {
        id: 'smoke',
        label: 'SMOKE',
        values: [2, 2, 0, 0, 0, 0, 0, 0, 0, 0],
        ruleRefs: ['C.4.4'],
        noteRefs: [],
      },
      {
        id: 'caliber-57mm',
        label: '≤ 57mm',
        values: [0, 0, -1, -1, -2, -2, -3, -3, -4, -4],
        ruleRefs: ['C.4.2'],
        noteRefs: [],
      },
      {
        id: 'caliber-40mm',
        label: '≤ 40mm',
        values: [0, 0, -1, -1, -1, -1, -1, -1, -1, -1],
        ruleRefs: ['C.4.2'],
        noteRefs: [],
      },
    ],
  },
  entries: [
    {
      id: 'case-a-first-hexspine',
      kind: 'caseAFirstHexspine',
      source: 'C5',
      caseId: 'A',
      label:
        'A. Firer outside CA — first hexspine changed (NA to Bounding First Fire; ×2 if firer in woods/building/rubble)',
      valueText: 'T +1 / ST +2 / NT +3',
      gunTypeValues: { t: 1, st: 2, nt: 3 },
      terrainMultiplier: 2,
      terrainDetail: 'Doubled for firer in woods/building/rubble.',
      ruleRefs: ['C.5.1'],
      noteRefs: ['na-sw'],
    },
    {
      id: 'case-a-additional-hexspine',
      kind: 'caseAAdditionalHexspine',
      source: 'C5',
      caseId: 'A',
      label: 'A. Firer outside CA — each additional hexspine changed',
      valueText: '+1 each',
      perHexspine: 1,
      terrainMultiplier: 2,
      terrainDetail: 'Doubled for firer in woods/building/rubble.',
      ruleRefs: ['C.5.1'],
      noteRefs: ['na-sw'],
    },
    {
      id: 'case-b-afph',
      kind: 'twoTier',
      source: 'C5',
      caseId: 'B',
      label: 'B. Fire in AFPh without entering a hex in that Player Turn',
      valueText: '+2 (+3 if in woods/building/rubble)',
      values: { first: 2, second: 3 },
      alternateDetail: 'Woods/building/rubble value used.',
      ruleRefs: ['C.5.2'],
      noteRefs: [],
    },
    {
      id: 'case-c-bounding-firer',
      kind: 'caseCBoundingFirer',
      source: 'C5',
      caseId: 'C',
      label: 'C. Bounding Firer — Case B plus gun type',
      valueText: 'Case B + [Stabilized: +1 / T/ST: +2 / NT: +3]',
      baseCaseEntryId: 'case-b-afph',
      stabilizedIncrement: 1,
      gunTypeIncrements: { t: 2, st: 2, nt: 3 },
      ruleRefs: ['C.5.3'],
      noteRefs: [],
    },
    {
      id: 'case-c1-restricted-aim',
      kind: 'subcase',
      source: 'C5',
      caseId: 'C1',
      label: 'C1. Bounding First Firer, Restricted Aim (2.5–3 MP in LOS of target)',
      valueText: 'Case C +1',
      baseCase: 'C',
      increment: 1,
      ruleRefs: ['C.5.3.1'],
      noteRefs: ['na-area', 'latw'],
    },
    {
      id: 'case-c2-limited-aim',
      kind: 'subcase',
      source: 'C5',
      caseId: 'C2',
      label: 'C2. Bounding First Firer, Limited Aim (≤ 2 MP in LOS of target)',
      valueText: 'Case C +2',
      baseCase: 'C',
      increment: 2,
      ruleRefs: ['C.5.3.2'],
      noteRefs: ['na-area', 'latw'],
    },
    {
      id: 'case-c3-latw-afph-backblast',
      kind: 'fixed',
      source: 'C5',
      caseId: 'C3',
      label:
        'C3. Firing LATW in AFPh / Backblast weapon from rubble or ground-level building (each)',
      valueText: '+2 each',
      amount: 2,
      perUnit: true,
      ruleRefs: ['C.5.3.4'],
      noteRefs: ['na-area', 'latw'],
    },
    {
      id: 'case-c4-motion-firer',
      kind: 'caseC4MotionFire',
      source: 'C5',
      caseId: 'C4',
      label: 'C4. Motion/Non-Stopped Firer',
      valueText: 'Stabilized: Case C/C1/C2 +1; Other: Case C/C1/C2 & lower dr ×2',
      stabilizedIncrement: 1,
      stabilizedDetail: 'Stabilized Motion Fire.',
      unstabilized: {
        mode: 'doubleLowerDr',
        drm: 0,
        detail: 'Double the lower dr of the To Hit DR (special dice mode).',
        warning:
          'Non-stabilized Motion Fire doubles the lower dr of the To Hit DR (C.5.3.5); hit probability uses the special roll.',
      },
      ruleRefs: ['C.5.3.5'],
      noteRefs: ['na-area', 'latw'],
    },
    {
      id: 'case-d-pinned',
      kind: 'fixed',
      source: 'C5',
      caseId: 'D',
      label: 'D. Pinned Firer/Spotter (Multiple ROF / Case F are NA)',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['C.5.4'],
      noteRefs: [],
    },
    {
      id: 'case-e-within-hex',
      kind: 'twoTier',
      source: 'C5',
      caseId: 'E',
      label: 'E. Fire within hex (Cases J3, J4, L, & M are NA; ×2 if firer in woods/building/rubble)',
      valueText: '+2 (+4 if firer in woods/building/rubble)',
      values: { first: 2, second: 4 },
      alternateDetail: 'Woods/building/rubble value used.',
      ruleRefs: ['C.5.5'],
      noteRefs: ['na-sw'],
    },
    {
      id: 'case-f-intensive-fire',
      kind: 'fixed',
      source: 'C5',
      caseId: 'F',
      label: 'F. Intensive Fire (B# -2; Case B, D, AFPh, stunned, pinned firer are NA)',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['C.5.6'],
      noteRefs: ['na-sw'],
    },
    {
      id: 'case-g-deliberate-immobilization',
      kind: 'fixed',
      source: 'C5',
      caseId: 'G',
      label: 'G. Deliberate Immobilization (Range ≤ 6 hexes; Case N is NA)',
      valueText: '+5',
      amount: 5,
      detailRuleRef: 'C.5.7.2',
      ruleRefs: ['C.5.7'],
      noteRefs: ['latw', 'hull-hit'],
    },
    {
      id: 'case-h-captured',
      kind: 'twoTier',
      source: 'C5',
      caseId: 'H',
      label: 'H. Captured/Non-qualified Infantry (B# -2; red TH#)',
      valueText: '+2 (+4 if both apply)',
      values: { first: 2, second: 4 },
      alternateDetail: 'Captured and non-qualified both apply.',
      ruleRefs: ['C.5.8'],
      noteRefs: [],
    },
    {
      id: 'case-i-buttoned-up',
      kind: 'fixed',
      source: 'C5',
      caseId: 'I',
      label: 'I. Buttoned Up AFV (MA/SA only; RST/1MT must be BU to fire MA)',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['C.5.9'],
      noteRefs: [],
    },
    {
      id: 'overstacked',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Overstacked: per vehicle/squad overstack',
      valueText: '+1 each',
      amount: 1,
      perUnit: true,
      ruleRefs: ['A.5.1.2'],
      noteRefs: ['latw'],
    },
    {
      id: 'encircled',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Encircled',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['A.7.7'],
      noteRefs: ['latw'],
    },
    {
      id: 'cx',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'CX',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['A.4.5.1'],
      noteRefs: [],
    },
    {
      id: 'spotted-fire',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Spotted Fire',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['C.9.3.1'],
      noteRefs: [],
    },
    {
      id: 'bypass-tca-change',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Bypass TCA change to/through side Target Facing',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['D.2.3.2.1'],
      noteRefs: [],
    },
    {
      id: 'bypass-tca-equal',
      kind: 'caseAFirstHexspine',
      source: 'C5',
      caseId: null,
      label: 'Bypass TCA equals side Target Facing',
      valueText: '+TH Case A, unless Case N applies',
      gunTypeValues: { t: 1, st: 2, nt: 3 },
      terrainMultiplier: 2,
      terrainDetail: 'Doubled for firer in woods/building/rubble.',
      ruleRefs: ['D.2.3.2.1', 'C.5.1'],
      noteRefs: [],
    },
    {
      id: 'stun',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Stun; per each Stun result (D.5.3.4; G.12.1.1.1; G.14.3.3; KGP SSR12)',
      valueText: '+1 each',
      amount: 1,
      perUnit: true,
      ruleRefs: ['D.5.3.4', 'G.12.1.1.1', 'G.14.3.3'],
      noteRefs: [],
    },
    {
      id: 'firer-in-ocean-heavy-surf',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Firer in Ocean during Heavy Surf if attack resolved on IFT',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['G.13.4.4.5'],
      noteRefs: ['latw'],
    },
    {
      id: 'leadership',
      kind: 'fixed',
      source: 'C5',
      caseId: null,
      label: 'Leadership',
      valueText: '+x',
      amount: -1,
      detail:
        'Base -1 leadership DRM for one leader directing fire (leadership rating +x is usually negative; A.7.5.3.1).',
      ruleRefs: ['A.7.5.3.1'],
      noteRefs: [],
    },
    {
      id: 'case-j-moving',
      kind: 'fixed',
      source: 'C6',
      caseId: 'J',
      label: 'J. Moving/Motion Vehicle or Dashing Infantry',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['C.6.1'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-j1-restricted-aim',
      kind: 'subcase',
      source: 'C6',
      caseId: 'J1',
      label: 'J1. Defensive First Fire vs Moving Vehicle (≤ 3 MP in Firer’s LOS)',
      valueText: 'Case J +1',
      baseCase: 'J',
      increment: 1,
      ruleRefs: ['C.6.1.1'],
      noteRefs: ['latw'],
    },
    {
      id: 'case-j2-limited-aim',
      kind: 'subcase',
      source: 'C6',
      caseId: 'J2',
      label: 'J2. Defensive First Fire vs Moving Vehicle (≤ 1 MP in Firer’s LOS) [J1 NA]',
      valueText: 'Case J +2',
      baseCase: 'J',
      increment: 2,
      ruleRefs: ['C.6.1.2'],
      noteRefs: ['latw'],
    },
    {
      id: 'case-j3-ffnam',
      kind: 'fixed',
      source: 'C6',
      caseId: 'J3',
      label: 'J3. FFNAM (Case J is NA)',
      valueText: '-1',
      amount: -1,
      ruleRefs: ['C.6.1.3'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-j4-ffmo',
      kind: 'fixed',
      source: 'C6',
      caseId: 'J4',
      label: 'J4. FFMO (Case J is NA)',
      valueText: '-1',
      amount: -1,
      ruleRefs: ['C.6.1.4'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-k-concealed',
      kind: 'fixed',
      source: 'C6',
      caseId: 'K',
      label: 'K. vs Concealed Target (or Area Fire)',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['C.6.2'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-l-point-blank',
      kind: 'caseLPointBlank',
      source: 'C6',
      caseId: 'L',
      label: 'L. Point Blank Range (Non-Stopped/Motion target/firer NA)',
      valueText: '-2 (2-hex range: -1)',
      oneHex: { amount: -2, detail: 'One-hex range.' },
      twoHex: { amount: -1, detail: 'Two-hex range.' },
      ruleRefs: ['C.6.3'],
      noteRefs: ['na-area'],
    },
    {
      id: 'case-m-bore-sighted',
      kind: 'fixed',
      source: 'C6',
      caseId: 'M',
      label: 'M. Bore Sighted Location (Case N, E is NA)',
      valueText: '-2',
      amount: -2,
      ruleRefs: ['C.6.4'],
      noteRefs: [],
    },
    {
      id: 'case-n-acquired',
      kind: 'caseNAcquired',
      source: 'C6',
      caseId: 'N',
      label: 'N. Acquired Target (NA to Case G)',
      valueText: 'as per Acquisition Counter',
      levels: { '-1': -1, '-2': -2 },
      minCaliberMm: TO_HIT_RULE_META.caseNMinCaliberMm,
      ruleRefs: ['C.6.5'],
      noteRefs: ['na-non-mortar-sw'],
    },
    {
      id: 'case-o-hazardous-movement',
      kind: 'fixed',
      source: 'C6',
      caseId: 'O',
      label: 'O. Target using Hazardous Movement (all Case J are NA)',
      valueText: '-2',
      amount: -2,
      ruleRefs: ['C.6.6'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-p-target-size',
      kind: 'casePTargetSize',
      source: 'C6',
      caseId: 'P',
      label: 'P. Target Size Modifier',
      valueText: '-2 to +2 (per Vehicle/Gun Target Counter)',
      bounds: { min: -2, max: 2 },
      ruleRefs: ['C.6.7'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'case-q-tem',
      kind: 'inputDriven',
      source: 'C6',
      caseId: 'Q',
      label: 'Q. TEM',
      valueText: 'Per TEM',
      input: 'tem',
      ruleRefs: ['C.6.8'],
      noteRefs: ['na-area', 'aerial', 'latw'],
    },
    {
      id: 'case-r-hindrance',
      kind: 'inputDriven',
      source: 'C6',
      caseId: 'R',
      label: 'R. LOS/LV Hindrance',
      valueText: 'Per LOS/LV Hindrance',
      input: 'hindrance',
      ruleRefs: ['C.6.9', 'E.3.1'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'vs-overstacked-personnel',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label: 'vs Overstacked Personnel: per overstacked squad',
      valueText: '-1 each',
      amount: -1,
      perUnit: true,
      ruleRefs: ['A.5.1.3.1'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'vs-motorcyclist',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label: 'vs Motorcyclist',
      valueText: '-1',
      amount: -1,
      ruleRefs: ['D.15.5'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'vs-cavalry',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label: 'vs Cavalry',
      valueText: '-2',
      amount: -2,
      ruleRefs: ['A.13.5'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'aerial-upper-cliff-cave',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label:
        'Aerial attack vs Upper-Cliff-cave/its contents: difference in levels above Base/Crest Level',
      valueText: '+1 per level',
      amount: 1,
      perUnit: true,
      detail:
        '+1 per level above Base/Crest Level (G.11.8.6); toggle applies one level.',
      ruleRefs: ['G.11.8.6'],
      noteRefs: ['aerial'],
    },
    {
      id: 'vs-wading-vehicle',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label: 'vs Wading Vehicle',
      valueText: '+2',
      amount: 2,
      ruleRefs: ['G.13.4.2.2'],
      noteRefs: ['aerial', 'latw'],
    },
    {
      id: 'target-in-ocean-heavy-surf',
      kind: 'fixed',
      source: 'C6',
      caseId: null,
      label: 'Target in Ocean during Heavy Surf if attack resolved on IFT',
      valueText: '+1',
      amount: 1,
      ruleRefs: ['G.13.4.4.5'],
      noteRefs: ['latw'],
    },
  ],
}
