<script setup lang="ts">
import { computed, ref } from 'vue'
import { caseGPreconditionReason } from '@/lib/asl/tankToHit'
import type { TankToHitDisabledCase } from '@/lib/asl/tankToHit'
import type {
  AslAcquiredLevel,
  AslAttackConditions,
  AslBoundingMpSpent,
  AslTargetType,
  AslWeaponKind,
} from '@/types/asl'

const props = withDefaults(
  defineProps<{
    conditions: AslAttackConditions
    targetType?: AslTargetType
    weaponKind?: AslWeaponKind
    caliberMm?: number
    isMortar?: boolean
    isIndirectFire?: boolean
    usesIfe?: boolean
    range?: number
    requiresButtonedUp?: boolean
    disabledCases?: readonly TankToHitDisabledCase[]
    caseGDisabledReason?: string | null
    /** Optional controlled stabilized toggle for callers that want it in the firing group. */
    stabilized?: boolean
    showStabilized?: boolean
  }>(),
  {
    targetType: 'vehicle',
    weaponKind: 'gun',
    caliberMm: 0,
    isMortar: false,
    isIndirectFire: false,
    usesIfe: false,
    range: 0,
    requiresButtonedUp: false,
    disabledCases: () => [],
    caseGDisabledReason: null,
    stabilized: false,
    showStabilized: false,
  },
)

const emit = defineEmits<{
  'update:stabilized': [value: boolean]
}>()

const BOUNDING_MP_OPTIONS: ReadonlyArray<{ id: AslBoundingMpSpent; label: string }> = [
  { id: '2.5-3', label: '2.5–3 MP' },
  { id: 'lte2', label: '≤ 2 MP' },
]

const TARGET_MP_OPTIONS: ReadonlyArray<{ id: 'lte1' | 'lte3'; label: string }> = [
  { id: 'lte1', label: '≤1' },
  { id: 'lte3', label: '≤3' },
]

const ACQUIRED_OPTIONS: ReadonlyArray<{ id: AslAcquiredLevel; label: string }> = [
  { id: 'none', label: 'None' },
  { id: '-1', label: '-1' },
  { id: '-2', label: '-2' },
]

const conditions = computed(() => props.conditions)
const targetType = computed(() => props.targetType)
const isArea = computed(() => targetType.value === 'area')
const isInfantry = computed(() => targetType.value === 'infantry')
const isVehicle = computed(() => targetType.value === 'vehicle')
const firingStatus = computed(() => conditions.value.firingStatus)
const isBounding = computed(
  () => firingStatus.value === 'bounding-fire' || firingStatus.value === 'motion-fire',
)
const isMotionFire = computed(() => firingStatus.value === 'motion-fire')
const isAfph = computed(() => firingStatus.value === 'afph-stationary')
const pinned = computed(() => conditions.value.pinned === true)
const intensiveFire = computed(() => conditions.value.intensiveFire === true)
const boreSighted = computed(() => conditions.value.boreSighted === true)
const acquiredSelected = computed(() => conditions.value.acquired !== 'none')
const inSameHex = computed(() => props.range === 0)
const hazardous = computed(() => conditions.value.hazardousMovement === true)
const hullDown = computed(() => conditions.value.hullDown === true)
const targetMoving = computed(() => conditions.value.targetMoving === true)
const defensiveFirstFire = computed(() => conditions.value.defensiveFirstFire === true)
const deliberate = computed(() => conditions.value.deliberateImmobilization === true)
const tem = computed(() => conditions.value.tem)
const hindrance = computed(() => conditions.value.hindrance)
const caHexspines = computed(() => conditions.value.caHexspines)
const leadership = computed(() => conditions.value.leadership)

const bffReason = computed(() =>
  isArea.value ? 'Not with Area Target Type' : null,
)
const motionFireReason = computed(() =>
  isArea.value
    ? 'Not with Area Target Type'
    : !isBounding.value
      ? 'Requires Bounding First Fire'
      : null,
)

const engineCaseReason = computed(() => {
  const map = new Map<string, string>()
  for (const disabled of props.disabledCases) {
    if (!map.has(disabled.key)) map.set(disabled.key, disabled.reason)
  }
  return map
})

function reasonFor(key: string, local: string | null): string | null {
  return engineCaseReason.value.get(key) ?? local
}

function toggleDisabled(reason: string | null, active: boolean): boolean {
  return Boolean(reason) && !active
}

const caReason = computed(() =>
  reasonFor(
    'case-a',
    isArea.value
      ? 'Not with Area Target Type'
      : isBounding.value
        ? 'Not with Bounding First Fire'
        : props.weaponKind === 'latw'
          ? 'Not applicable to LATW'
          : props.weaponKind === 'mg'
            ? 'Not applicable to MG/SW'
            : null,
  ),
)

const pinnedReason = computed(() =>
  intensiveFire.value ? 'Not with Intensive Fire' : null,
)

const intensiveReason = computed(() =>
  reasonFor(
    'case-f',
    props.weaponKind !== 'gun'
      ? 'Only Guns may use Intensive Fire.'
      : pinned.value
        ? 'Not with Pinned firer'
        : isAfph.value
          ? 'Not in the Advance Fire Phase'
          : null,
  ),
)

const caseGReason = computed(() => {
  if (props.caseGDisabledReason) return props.caseGDisabledReason
  const engine = engineCaseReason.value.get('case-g') ?? null
  if (engine) return engine
  return caseGPreconditionReason({
    targetType: targetType.value,
    profile: {
      weaponKind: props.weaponKind,
      isIndirectFire: props.isIndirectFire,
      usesIfe: props.usesIfe,
      isIfe: props.usesIfe,
    },
    conditions: conditions.value,
    range: props.range,
  })
})

const targetMovingReason = computed(() =>
  isArea.value
    ? 'Not applicable to Area Target Type'
    : hazardous.value
      ? 'Not with Hazardous Movement (Case O)'
      : null,
)

const targetMpReason = computed(() => {
  if (hazardous.value) return 'Not with Hazardous Movement (Case O)'
  if (!targetMoving.value) return 'Requires a moving target'
  return null
})

const ffnamReason = computed(() =>
  reasonFor(
    'case-j3',
    !isInfantry.value
      ? 'Applies only to moving Infantry'
      : hazardous.value
        ? 'Not with Hazardous Movement (Case O)'
        : inSameHex.value
          ? 'Not with fire within hex (Case E)'
          : !targetMoving.value
            ? 'Requires a moving Infantry target.'
            : !defensiveFirstFire.value
              ? 'Requires Defensive First Fire.'
              : null,
  ),
)

const ffmoReason = computed(() =>
  reasonFor(
    'case-j4',
    !isInfantry.value
      ? 'Applies only to moving Infantry'
      : hazardous.value
        ? 'Not with Hazardous Movement (Case O)'
        : inSameHex.value
          ? 'Not with fire within hex (Case E)'
          : !targetMoving.value
            ? 'Requires a moving Infantry target.'
            : !defensiveFirstFire.value
              ? 'Requires Defensive First Fire.'
              : null,
  ),
)

const targetImmobilizedReason = computed(() =>
  deliberate.value ? 'Not with Deliberate Immobilization' : null,
)

const acquiredReason = computed(() => {
  if (boreSighted.value) {
    return reasonFor(
      'case-n',
      'Not with Bore-sighted location (choose one; Case M applied)',
    )
  }
  if (deliberate.value) {
    return reasonFor('case-n', 'NA for Deliberate Immobilization (Case G)')
  }
  if (
    !props.isMortar &&
    (props.weaponKind === 'mg' || props.weaponKind === 'latw')
  ) {
    return reasonFor('case-n', 'NA to non-mortar SW.')
  }
  if (props.weaponKind === 'gun' && !props.isMortar && props.caliberMm < 20) {
    return reasonFor('case-n', 'Requires a Gun of at least 20mm.')
  }
  return reasonFor('case-n', null)
})

const boreSightedReason = computed(() => {
  if (inSameHex.value) {
    return reasonFor('case-m', 'Not with fire within hex (Case E)')
  }
  if (acquiredSelected.value) {
    return 'Not with Acquisition (choose one)'
  }
  return reasonFor('case-m', null)
})

const bypassTcaEqualReason = computed(() => reasonFor('bypass-tca-equal', null))

const FIRER_OTHER_CONDITIONS = [
  'overstacked',
  'encircled',
  'bypassTcaChange',
  'bypassTcaEqual',
  'stun',
  'firerInOceanHeavySurf',
] as const

const TARGET_OTHER_CONDITIONS = [
  'vsOverstackedPersonnel',
  'vsMotorcyclist',
  'vsCavalry',
  'aerialUpperCliffCave',
  'vsWadingVehicle',
  'targetInOceanHeavySurf',
] as const

type OtherBooleanCondition =
  | (typeof FIRER_OTHER_CONDITIONS)[number]
  | (typeof TARGET_OTHER_CONDITIONS)[number]

const firerOtherOpen = ref(false)
const targetOtherOpen = ref(false)

const firerOtherActiveCount = computed(
  () => FIRER_OTHER_CONDITIONS.filter((key) => conditions.value[key]).length,
)
const targetOtherActiveCount = computed(
  () => TARGET_OTHER_CONDITIONS.filter((key) => conditions.value[key]).length,
)

function toggleFirerOther(): void {
  firerOtherOpen.value = !firerOtherOpen.value
}

function toggleTargetOther(): void {
  targetOtherOpen.value = !targetOtherOpen.value
}

function setOtherCondition(key: OtherBooleanCondition, value: boolean): void {
  if (key === 'bypassTcaEqual' && value && bypassTcaEqualReason.value !== null) return
  conditions.value[key] = value
}

const temReason = computed(() =>
  reasonFor(
    'case-q',
    isArea.value
      ? 'TEM does not apply to Area Target Type'
      : hullDown.value
        ? 'Not with Hull Down (choose one)'
        : null,
  ),
)

function toggleAfph(): void {
  if (isAfph.value) {
    conditions.value.firingStatus = 'normal'
    return
  }
  conditions.value.firingStatus = 'afph-stationary'
  conditions.value.intensiveFire = false
}

function toggleBff(): void {
  if (isArea.value) return
  if (isBounding.value) {
    conditions.value.firingStatus = 'normal'
    return
  }
  conditions.value.firingStatus = 'bounding-fire'
  conditions.value.caChanged = false
  conditions.value.caHexspines = 0
}

function toggleMotionFire(): void {
  if (isArea.value || !isBounding.value) return
  conditions.value.firingStatus = isMotionFire.value ? 'bounding-fire' : 'motion-fire'
}

function setBoundingMp(value: AslBoundingMpSpent): void {
  conditions.value.boundingMpSpent =
    conditions.value.boundingMpSpent === value ? 'gt3' : value
}

function setPinned(value: boolean): void {
  if (value && intensiveFire.value) return
  conditions.value.pinned = value
}

function setIntensiveFire(value: boolean): void {
  if (value && (pinned.value || intensiveReason.value !== null)) return
  conditions.value.intensiveFire = value
}

function setButtonedUp(value: boolean): void {
  conditions.value.buttonedUp = value
}

function setInFirerTerrain(value: boolean): void {
  conditions.value.inFirerTerrain = value
}

function setCaHexspines(value: number): void {
  if (caReason.value !== null) return
  const next = Math.max(
    0,
    Math.trunc(Number.isFinite(value) ? value : 0),
  )
  conditions.value.caHexspines = next
  conditions.value.caChanged = next > 0
}

function stepCaHexspines(delta: number): void {
  if (caReason.value !== null) return
  const current = Number.isFinite(caHexspines.value)
    ? Math.trunc(caHexspines.value)
    : 0
  setCaHexspines(current + delta)
}

function onCaHexspinesInput(event: Event): void {
  if (caReason.value !== null) return
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  setCaHexspines(raw.trim() === '' || !Number.isFinite(parsed) ? 0 : parsed)
}

function setCx(value: boolean): void {
  conditions.value.cx = value
}

function setSpottedFire(value: boolean): void {
  conditions.value.spottedFire = value
}

function setLeadership(value: number): void {
  const parsed = Number.isFinite(value) ? Math.trunc(value) : 0
  conditions.value.leadership = Math.max(-10, Math.min(10, parsed))
}

function stepLeadership(delta: number): void {
  setLeadership(leadership.value + delta)
}

function onLeadershipInput(event: Event): void {
  setLeadership(Number((event.target as HTMLInputElement).value))
}

function setCaptured(value: boolean): void {
  conditions.value.captured = value
}

function setNonQualified(value: boolean): void {
  conditions.value.nonQualified = value
}

function setDeliberate(value: boolean): void {
  if (value && caseGReason.value !== null) return
  conditions.value.deliberateImmobilization = value
  if (value && acquiredSelected.value) {
    conditions.value.acquired = 'none'
  }
}

function setTargetMoving(value: boolean): void {
  if (value && targetMovingReason.value !== null) return
  conditions.value.targetMoving = value
  if (value) {
    conditions.value.defensiveFirstFire = true
  } else {
    conditions.value.defensiveFirstFire = false
    conditions.value.ffnam = false
    conditions.value.ffmo = false
    conditions.value.targetMpSpent = 'other'
  }
}

function setTargetMpSpent(value: 'lte1' | 'lte3'): void {
  if (targetMpReason.value !== null) return
  if (conditions.value.targetMpSpent === value) {
    conditions.value.targetMpSpent = 'other'
    return
  }
  conditions.value.targetMpSpent = value
  conditions.value.defensiveFirstFire = true
}

function setFfnam(value: boolean): void {
  if (value && ffnamReason.value !== null) return
  conditions.value.ffnam = value
}

function setFfmo(value: boolean): void {
  if (value && ffmoReason.value !== null) return
  conditions.value.ffmo = value
}

function setTargetImmobilized(value: boolean): void {
  conditions.value.targetImmobilized = value
}

function setConcealed(value: boolean): void {
  conditions.value.concealed = value
}

function setHazardous(value: boolean): void {
  conditions.value.hazardousMovement = value
  if (value) {
    conditions.value.targetMoving = false
    conditions.value.defensiveFirstFire = false
    conditions.value.ffnam = false
    conditions.value.ffmo = false
    conditions.value.targetMpSpent = 'other'
  }
}

function setAcquired(value: AslAcquiredLevel): void {
  if (value !== conditions.value.acquired && acquiredReason.value !== null) return
  conditions.value.acquired = value
  if (value !== 'none') conditions.value.bypassTcaEqual = false
}

function setBoreSighted(value: boolean): void {
  if (value && boreSightedReason.value !== null) return
  conditions.value.boreSighted = value
}

function setTem(value: number): void {
  const parsed = Number.isFinite(value) ? Math.trunc(value) : 0
  conditions.value.tem = parsed
}

function stepTem(delta: number): void {
  if (temReason.value !== null) return
  setTem(Math.max(-10, Math.min(10, tem.value + delta)))
}

function setHindrance(value: number): void {
  const parsed = Number.isFinite(value) ? Math.trunc(value) : 0
  conditions.value.hindrance = Math.max(0, Math.min(20, parsed))
}

function stepHindrance(delta: number): void {
  setHindrance(hindrance.value + delta)
}

function setStabilized(value: boolean): void {
  emit('update:stabilized', value)
}
</script>

<template>
  <div
    data-test="tank-attack-conditions"
    class="@container/tank-conditions flex flex-col gap-3"
  >
    <section
      data-test="conditions-firing-status"
      class="rounded-md border border-border/70 bg-background p-2"
    >
      <h4 class="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Firing status
      </h4>
      <div class="flex flex-wrap gap-1">
        <button
          type="button"
          data-test="firing-status-afph-stationary"
          :aria-pressed="isAfph ? 'true' : 'false'"
          aria-label="Advancing Fire Phase (stationary)"
          title="Advancing Fire Phase (stationary)"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
          :class="
            isAfph
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="toggleAfph"
        >
          AFPh
        </button>
        <button
          type="button"
          data-test="firing-status-bounding-fire"
          :aria-pressed="isBounding ? 'true' : 'false'"
          :disabled="bffReason !== null"
          :title="bffReason ?? 'Bounding/First Fire'"
          aria-label="Bounding/First Fire"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          :class="
            isBounding
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="toggleBff"
        >
          BFF
        </button>
        <button
          type="button"
          data-test="firing-status-motion-fire"
          :aria-pressed="isMotionFire ? 'true' : 'false'"
          :disabled="motionFireReason !== null"
          :title="motionFireReason ?? 'Motion Fire'"
          aria-label="Motion Fire"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          :class="
            isMotionFire
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="toggleMotionFire"
        >
          Motion Fire
        </button>
        <button
          v-if="props.showStabilized"
          type="button"
          data-test="conditions-stabilized"
          :aria-pressed="props.stabilized ? 'true' : 'false'"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
          :class="
            props.stabilized
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="setStabilized(!props.stabilized)"
        >
          Stabilized
        </button>
      </div>
      <p
        v-if="isArea"
        data-test="firing-status-area-reason"
        class="mt-1.5 text-[10px] leading-snug text-muted-foreground"
      >
        Area Target Type cannot use Bounding First Fire or Motion Fire.
      </p>

      <div
        v-if="isBounding"
        data-test="bounding-mp"
        class="mt-2 flex items-center gap-1"
      >
        <button
          v-for="option in BOUNDING_MP_OPTIONS"
          :key="option.id"
          type="button"
          :data-test="`bounding-mp-${option.id}`"
          :aria-pressed="conditions.boundingMpSpent === option.id ? 'true' : 'false'"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
          :class="
            conditions.boundingMpSpent === option.id
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="setBoundingMp(option.id)"
        >
          {{ option.label }}
        </button>
      </div>
    </section>

    <div class="grid grid-cols-1 gap-3 @min-[520px]/tank-conditions:grid-cols-2">
      <section
        data-test="conditions-firer"
        class="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-background p-2"
      >
        <h4 class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Firer
        </h4>

        <div data-test="firer-row-1" class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="condition-buttoned-up"
            :aria-pressed="conditions.buttonedUp ? 'true' : 'false'"
            aria-label="Buttoned Up"
            title="Buttoned Up"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.buttonedUp
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setButtonedUp(!conditions.buttonedUp)"
          >
            BU
          </button>
          <button
            type="button"
            data-test="condition-pinned"
            :aria-pressed="conditions.pinned ? 'true' : 'false'"
            :disabled="toggleDisabled(pinnedReason, pinned)"
            aria-label="Pinned"
            :title="pinnedReason ?? 'Pinned'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.pinned
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setPinned(!conditions.pinned)"
          >
            Pinned
          </button>
          <button
            type="button"
            data-test="condition-intensive-fire"
            :aria-pressed="conditions.intensiveFire ? 'true' : 'false'"
            :disabled="toggleDisabled(intensiveReason, intensiveFire)"
            aria-label="Intensive Fire"
            :title="intensiveReason ?? 'Intensive Fire'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.intensiveFire
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setIntensiveFire(!conditions.intensiveFire)"
          >
            Intensive
          </button>
          <button
            type="button"
            data-test="condition-spotted-fire"
            :aria-pressed="conditions.spottedFire ? 'true' : 'false'"
            aria-label="Spotted Fire"
            title="Spotted Fire, +2 (C.9.3.1)"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.spottedFire
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setSpottedFire(!conditions.spottedFire)"
          >
            Spotted
          </button>
        </div>

        <p
          v-if="pinnedReason && !pinned"
          data-test="condition-pinned-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ pinnedReason }}
        </p>
        <p
          v-if="intensiveReason && !intensiveFire"
          data-test="condition-intensive-fire-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ intensiveReason }}
        </p>
        <p
          v-if="props.requiresButtonedUp && !conditions.buttonedUp"
          data-test="requires-buttoned-up-note"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          RST/1MT must be Buttoned Up to fire the MA.
        </p>

        <div data-test="firer-row-2" class="flex flex-wrap items-center gap-1">
          <span
            data-test="ca-change-label"
            class="text-[11px] font-medium text-muted-foreground"
          >
            CA change
          </span>
          <div class="flex items-center gap-1" data-test="ca-hexspines">
            <button
              type="button"
              data-test="ca-hexspines-decrement"
              aria-label="Decrease CA change in hexspines"
              :disabled="caReason !== null || caHexspines <= 0"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepCaHexspines(-1)"
            >
              −
            </button>
            <input
              type="number"
              step="1"
              min="0"
              data-test="ca-hexspines-input"
              aria-label="CA change in hexspines"
              :title="caReason ?? 'CA change in hexspines (0 = unchanged)'"
              :value="caHexspines"
              :disabled="caReason !== null"
              class="tank-number-input h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-45"
              @input="onCaHexspinesInput"
            />
            <button
              type="button"
              data-test="ca-hexspines-increment"
              aria-label="Increase CA change in hexspines"
              :disabled="caReason !== null"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepCaHexspines(1)"
            >
              +
            </button>
          </div>
          <button
            type="button"
            data-test="condition-in-firer-terrain"
            :aria-pressed="conditions.inFirerTerrain ? 'true' : 'false'"
            aria-label="In woods/building/rubble"
            title="In woods/building/rubble"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.inFirerTerrain
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setInFirerTerrain(!conditions.inFirerTerrain)"
          >
            In woods/building/rubble
          </button>
        </div>
        <p
          v-if="caReason"
          data-test="condition-ca-changed-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ caReason }}
        </p>

        <div data-test="firer-row-3" class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="condition-cx"
            :aria-pressed="conditions.cx ? 'true' : 'false'"
            aria-label="CX"
            title="CX, +1 (A.4.5.1)"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.cx
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setCx(!conditions.cx)"
          >
            CX
          </button>
          <span
            class="text-[11px] font-medium text-muted-foreground"
            title="Leadership DRM (A.7.5.3.1)"
          >
            Ldr
          </span>
          <div class="flex items-center gap-1" data-test="leadership-control">
            <button
              type="button"
              data-test="leadership-decrement"
              aria-label="Decrease leadership DRM"
              :disabled="leadership <= -10"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepLeadership(-1)"
            >
              −
            </button>
            <input
              type="number"
              step="1"
              min="-10"
              max="10"
              data-test="leadership-input"
              aria-label="Leadership DRM"
              title="Leadership DRM (A.7.5.3.1)"
              :value="leadership"
              class="tank-number-input h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              @input="onLeadershipInput"
            />
            <button
              type="button"
              data-test="leadership-increment"
              aria-label="Increase leadership DRM"
              :disabled="leadership >= 10"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepLeadership(1)"
            >
              +
            </button>
          </div>
        </div>

        <div data-test="firer-row-4" class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="condition-non-qualified"
            :aria-pressed="conditions.nonQualified ? 'true' : 'false'"
            aria-label="Non-Qualified"
            title="Non-Qualified"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.nonQualified
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setNonQualified(!conditions.nonQualified)"
          >
            Non-Qualified
          </button>
          <button
            type="button"
            data-test="condition-captured"
            :aria-pressed="conditions.captured ? 'true' : 'false'"
            aria-label="Captured"
            title="Captured"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.captured
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setCaptured(!conditions.captured)"
          >
            Captured
          </button>
          <button
            type="button"
            data-test="condition-deliberate-immobilization"
            :aria-pressed="conditions.deliberateImmobilization ? 'true' : 'false'"
            :disabled="toggleDisabled(caseGReason, deliberate)"
            aria-label="Deliberate Immobilization"
            :title="caseGReason ?? 'Deliberate Immobilization'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.deliberateImmobilization
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setDeliberate(!conditions.deliberateImmobilization)"
          >
            Delib. Immobilization
          </button>
        </div>
        <p
          v-if="caseGReason"
          data-test="condition-deliberate-immobilization-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ caseGReason }}
        </p>

        <div
          data-test="conditions-firer-other"
          class="flex flex-col gap-1 border-t border-border/60 pt-2"
        >
          <button
            type="button"
            data-test="conditions-firer-other-toggle"
            :aria-expanded="firerOtherOpen ? 'true' : 'false'"
            aria-controls="conditions-firer-other-panel"
            class="flex min-h-8 w-full items-center justify-between gap-2 rounded border border-border bg-secondary px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            @click="toggleFirerOther"
          >
            <span>Other firer modifiers</span>
            <span
              data-test="conditions-firer-other-count"
              :aria-label="`${firerOtherActiveCount} active`"
              class="rounded bg-background px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground"
            >
              {{ firerOtherActiveCount }} active
            </span>
          </button>
          <div
            v-if="firerOtherOpen"
            id="conditions-firer-other-panel"
            data-test="conditions-firer-other-panel"
            class="flex flex-col gap-1"
          >
          <div class="flex flex-wrap gap-1">
            <button
              type="button"
              data-test="condition-overstacked"
              :aria-pressed="conditions.overstacked ? 'true' : 'false'"
              title="Per vehicle/squad overstack, +1 each (A.5.1.2)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.overstacked
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('overstacked', !conditions.overstacked)"
            >
              Overstacked
            </button>
            <button
              type="button"
              data-test="condition-encircled"
              :aria-pressed="conditions.encircled ? 'true' : 'false'"
              title="Encircled, +1 (A.7.7)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.encircled
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('encircled', !conditions.encircled)"
            >
              Encircled
            </button>
            <button
              type="button"
              data-test="condition-bypass-tca-change"
              :aria-pressed="conditions.bypassTcaChange ? 'true' : 'false'"
              title="Bypass TCA change to/through side Target Facing, +1 (D.2.3.2.1)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.bypassTcaChange
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('bypassTcaChange', !conditions.bypassTcaChange)"
            >
              Bypass TCA change
            </button>
            <button
              type="button"
              data-test="condition-bypass-tca-equal"
              :aria-pressed="conditions.bypassTcaEqual ? 'true' : 'false'"
              :disabled="toggleDisabled(bypassTcaEqualReason, conditions.bypassTcaEqual)"
              :title="
                bypassTcaEqualReason ??
                'Bypass TCA equals side Target Facing: +TH Case A, unless Case N applies (D.2.3.2.1; C.5.1)'
              "
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.bypassTcaEqual
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('bypassTcaEqual', !conditions.bypassTcaEqual)"
            >
              Bypass TCA equals side facing
            </button>
            <button
              type="button"
              data-test="condition-stun"
              :aria-pressed="conditions.stun ? 'true' : 'false'"
              title="Stun: per each Stun result, +1 each (D.5.3.4; G.12.1.1.1; G.14.3.3; KGP SSR12)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.stun
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('stun', !conditions.stun)"
            >
              Stun
            </button>
            <button
              type="button"
              data-test="condition-firer-in-ocean-heavy-surf"
              :aria-pressed="conditions.firerInOceanHeavySurf ? 'true' : 'false'"
              title="Firer in Ocean during Heavy Surf if attack resolved on IFT, +1 (G.13.4.4.5)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.firerInOceanHeavySurf
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="
                setOtherCondition(
                  'firerInOceanHeavySurf',
                  !conditions.firerInOceanHeavySurf,
                )
              "
            >
              Firer in ocean heavy surf
            </button>
          </div>
          <p
            v-if="bypassTcaEqualReason"
            data-test="condition-bypass-tca-equal-reason"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ bypassTcaEqualReason }}
          </p>
          </div>
        </div>
      </section>

      <section
        data-test="conditions-target"
        class="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-background p-2"
      >
        <h4 class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Target
        </h4>

        <div class="flex flex-wrap gap-1">
          <button
            type="button"
            data-test="condition-target-moving"
            :aria-pressed="conditions.targetMoving ? 'true' : 'false'"
            :disabled="toggleDisabled(targetMovingReason, targetMoving)"
            :title="targetMovingReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.targetMoving
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setTargetMoving(!conditions.targetMoving)"
          >
            Moving
          </button>
          <div
            v-if="conditions.targetMoving && targetType === 'vehicle'"
            data-test="target-mp-group"
            class="inline-flex items-center gap-1"
          >
            <button
              v-for="option in TARGET_MP_OPTIONS"
              :key="option.id"
              type="button"
              :data-test="`target-mp-${option.id}`"
              :aria-pressed="conditions.targetMpSpent === option.id ? 'true' : 'false'"
              :disabled="
                toggleDisabled(
                  targetMpReason,
                  conditions.targetMpSpent === option.id,
                )
              "
              :title="targetMpReason ? targetMpReason : `≤${option.id === 'lte1' ? '1' : '3'} MP spent in continuous LOS`"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.targetMpSpent === option.id
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setTargetMpSpent(option.id)"
            >
              {{ option.label }}
            </button>
          </div>
          <div
            v-if="conditions.targetMoving && isInfantry"
            data-test="infantry-movement-options"
            class="inline-flex flex-wrap items-center gap-1"
          >
            <button
              type="button"
              data-test="condition-ffnam"
              :aria-pressed="conditions.ffnam ? 'true' : 'false'"
              :disabled="toggleDisabled(ffnamReason, conditions.ffnam)"
              :title="ffnamReason ?? undefined"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.ffnam
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setFfnam(!conditions.ffnam)"
            >
              FFNAM
            </button>
            <button
              type="button"
              data-test="condition-ffmo"
              :aria-pressed="conditions.ffmo ? 'true' : 'false'"
              :disabled="toggleDisabled(ffmoReason, conditions.ffmo)"
              :title="ffmoReason ?? undefined"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.ffmo
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setFfmo(!conditions.ffmo)"
            >
              FFMO
            </button>
          </div>
          <button
            type="button"
            data-test="condition-concealed"
            :aria-pressed="conditions.concealed ? 'true' : 'false'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.concealed
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setConcealed(!conditions.concealed)"
          >
            Concealed
          </button>
          <button
            type="button"
            data-test="condition-hazardous-movement"
            :aria-pressed="conditions.hazardousMovement ? 'true' : 'false'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.hazardousMovement
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setHazardous(!conditions.hazardousMovement)"
          >
            Hazardous Movement
          </button>
          <button
            type="button"
            data-test="condition-bore-sighted"
            :aria-pressed="conditions.boreSighted ? 'true' : 'false'"
            :disabled="toggleDisabled(boreSightedReason, boreSighted)"
            :title="boreSightedReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.boreSighted
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setBoreSighted(!conditions.boreSighted)"
          >
            Bore-sighted
          </button>
          <button
            v-if="isVehicle"
            type="button"
            data-test="condition-target-immobilized"
            :aria-pressed="conditions.targetImmobilized ? 'true' : 'false'"
            :disabled="
              toggleDisabled(
                targetImmobilizedReason,
                conditions.targetImmobilized === true,
              )
            "
            :title="targetImmobilizedReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.targetImmobilized
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setTargetImmobilized(!conditions.targetImmobilized)"
          >
            Target immobilized
          </button>
        </div>

        <p
          v-if="targetMovingReason && !targetMoving"
          data-test="condition-target-moving-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ targetMovingReason }}
        </p>
        <p
          v-if="conditions.targetMoving && isInfantry && ffnamReason && !conditions.ffnam"
          data-test="condition-ffnam-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ ffnamReason }}
        </p>
        <p
          v-if="conditions.targetMoving && isInfantry && ffmoReason && !conditions.ffmo"
          data-test="condition-ffmo-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ ffmoReason }}
        </p>
        <p
          v-if="boreSightedReason && !boreSighted"
          data-test="condition-bore-sighted-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ boreSightedReason }}
        </p>
        <p
          v-if="targetImmobilizedReason && !conditions.targetImmobilized"
          data-test="condition-target-immobilized-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ targetImmobilizedReason }}
        </p>

        <div class="flex flex-col gap-1">
          <span class="text-[10px] font-medium text-muted-foreground">Acquired</span>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="option in ACQUIRED_OPTIONS"
              :key="option.id"
              type="button"
              :data-test="`acquired-${option.id}`"
              :aria-pressed="conditions.acquired === option.id ? 'true' : 'false'"
              :disabled="
                acquiredReason !== null &&
                conditions.acquired !== option.id
              "
              :title="acquiredReason ?? undefined"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.acquired === option.id
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setAcquired(option.id)"
            >
              {{ option.label }}
            </button>
          </div>
          <p
            v-if="acquiredReason"
            data-test="acquired-reason"
            class="text-[10px] leading-snug text-muted-foreground"
          >
            {{ acquiredReason }}
          </p>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">TEM</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                data-test="tem-decrement"
                aria-label="Decrease TEM"
                :disabled="temReason !== null || tem <= -10"
                class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                @click="stepTem(-1)"
              >
                −
              </button>
              <input
                type="number"
                step="1"
                data-test="tem-input"
                aria-label="TEM"
                :value="tem"
                :disabled="temReason !== null"
                class="tank-number-input h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-45"
                @input="setTem(Number(($event.target as HTMLInputElement).value))"
              />
              <button
                type="button"
                data-test="tem-increment"
                aria-label="Increase TEM"
                :disabled="temReason !== null || tem >= 10"
                class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                @click="stepTem(1)"
              >
                +
              </button>
            </div>
            <p
              v-if="temReason"
              data-test="tem-reason"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              {{ temReason }}
            </p>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-[10px] font-medium text-muted-foreground">Hindrance</span>
            <div class="flex items-center gap-1">
              <button
                type="button"
                data-test="condition-hindrance-decrement"
                aria-label="Decrease hindrance"
                :disabled="hindrance <= 0"
                class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                @click="stepHindrance(-1)"
              >
                −
              </button>
              <input
                type="number"
                step="1"
                min="0"
                data-test="hindrance-input"
                aria-label="Hindrance"
                :value="hindrance"
                class="tank-number-input h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                @input="setHindrance(Number(($event.target as HTMLInputElement).value))"
              />
              <button
                type="button"
                data-test="condition-hindrance-increment"
                aria-label="Increase hindrance"
                :disabled="hindrance >= 20"
                class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                @click="stepHindrance(1)"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div
          data-test="conditions-target-other"
          class="flex flex-col gap-1 border-t border-border/60 pt-2"
        >
          <button
            type="button"
            data-test="conditions-target-other-toggle"
            :aria-expanded="targetOtherOpen ? 'true' : 'false'"
            aria-controls="conditions-target-other-panel"
            class="flex min-h-8 w-full items-center justify-between gap-2 rounded border border-border bg-secondary px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            @click="toggleTargetOther"
          >
            <span>Other target modifiers</span>
            <span
              data-test="conditions-target-other-count"
              :aria-label="`${targetOtherActiveCount} active`"
              class="rounded bg-background px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground"
            >
              {{ targetOtherActiveCount }} active
            </span>
          </button>
          <div
            v-if="targetOtherOpen"
            id="conditions-target-other-panel"
            data-test="conditions-target-other-panel"
            class="flex flex-col gap-1"
          >
          <div class="flex flex-wrap gap-1">
            <button
              type="button"
              data-test="condition-vs-overstacked-personnel"
              :aria-pressed="conditions.vsOverstackedPersonnel ? 'true' : 'false'"
              title="vs Overstacked Personnel: per overstacked squad, -1 each (A.5.1.3.1)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.vsOverstackedPersonnel
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="
                setOtherCondition(
                  'vsOverstackedPersonnel',
                  !conditions.vsOverstackedPersonnel,
                )
              "
            >
              vs Overstacked personnel
            </button>
            <button
              type="button"
              data-test="condition-vs-motorcyclist"
              :aria-pressed="conditions.vsMotorcyclist ? 'true' : 'false'"
              title="vs Motorcyclist, -1 (D.15.5)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.vsMotorcyclist
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('vsMotorcyclist', !conditions.vsMotorcyclist)"
            >
              vs Motorcyclist
            </button>
            <button
              type="button"
              data-test="condition-vs-cavalry"
              :aria-pressed="conditions.vsCavalry ? 'true' : 'false'"
              title="vs Cavalry, -2 (A.13.5)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.vsCavalry
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('vsCavalry', !conditions.vsCavalry)"
            >
              vs Cavalry
            </button>
            <button
              type="button"
              data-test="condition-aerial-upper-cliff-cave"
              :aria-pressed="conditions.aerialUpperCliffCave ? 'true' : 'false'"
              title="Aerial attack vs Upper-Cliff-cave/its contents: +1 per level above Base/Crest Level (G.11.8.6)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.aerialUpperCliffCave
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="
                setOtherCondition(
                  'aerialUpperCliffCave',
                  !conditions.aerialUpperCliffCave,
                )
              "
            >
              Aerial vs upper-cliff cave
            </button>
            <button
              type="button"
              data-test="condition-vs-wading-vehicle"
              :aria-pressed="conditions.vsWadingVehicle ? 'true' : 'false'"
              title="vs Wading Vehicle, +2 (G.13.4.2.2)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.vsWadingVehicle
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('vsWadingVehicle', !conditions.vsWadingVehicle)"
            >
              vs Wading vehicle
            </button>
            <button
              type="button"
              data-test="condition-target-in-ocean-heavy-surf"
              :aria-pressed="conditions.targetInOceanHeavySurf ? 'true' : 'false'"
              title="Target in Ocean during Heavy Surf if attack resolved on IFT, +1 (G.13.4.4.5)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.targetInOceanHeavySurf
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="
                setOtherCondition(
                  'targetInOceanHeavySurf',
                  !conditions.targetInOceanHeavySurf,
                )
              "
            >
              Target in ocean heavy surf
            </button>
          </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
