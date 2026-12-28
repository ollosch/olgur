<script setup lang="ts">
import { computed } from 'vue'
import { caseGPreconditionReason } from '@/lib/asl/tankToHit'
import type { TankToHitDisabledCase } from '@/lib/asl/tankToHit'
import type {
  AslAcquiredLevel,
  AslAttackConditions,
  AslBoundingMpSpent,
  AslFiringStatus,
  AslTargetMpSpent,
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

const FIRING_STATUSES: ReadonlyArray<{ id: AslFiringStatus; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'afph-stationary', label: 'Advancing Fire Phase (stationary)' },
  { id: 'bounding-fire', label: 'Bounding/First Fire' },
  { id: 'motion-fire', label: 'Motion Fire' },
]

const BOUNDING_MP_OPTIONS: ReadonlyArray<{ id: AslBoundingMpSpent; label: string }> = [
  { id: 'gt3', label: '> 3 MP' },
  { id: '2.5-3', label: '2.5–3 MP' },
  { id: 'lte2', label: '≤ 2 MP' },
]

const TARGET_MP_OPTIONS: ReadonlyArray<{ id: AslTargetMpSpent; label: string }> = [
  { id: 'lte1', label: '≤ 1 MP' },
  { id: 'lte3', label: '≤ 3 MP' },
  { id: 'other', label: 'Other' },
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
const isAfph = computed(() => firingStatus.value === 'afph-stationary')
const pinned = computed(() => conditions.value.pinned === true)
const intensiveFire = computed(() => conditions.value.intensiveFire === true)
const boreSighted = computed(() => conditions.value.boreSighted === true)
const acquiredSelected = computed(() => conditions.value.acquired !== 'none')
const sameHex = computed(() => conditions.value.sameHex === true)
const hazardous = computed(() => conditions.value.hazardousMovement === true)
const hullDown = computed(() => conditions.value.hullDown === true)
const targetMoving = computed(() => conditions.value.targetMoving === true)
const defensiveFirstFire = computed(() => conditions.value.defensiveFirstFire === true)
const deliberate = computed(() => conditions.value.deliberateImmobilization === true)
const tem = computed(() => conditions.value.tem)
const hindrance = computed(() => conditions.value.hindrance)
const caHexspines = computed(() => conditions.value.caHexspines)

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

function firingStatusDisabled(status: AslFiringStatus): boolean {
  return (
    isArea.value &&
    (status === 'bounding-fire' || status === 'motion-fire') &&
    conditions.value.firingStatus !== status
  )
}

function firingStatusReason(status: AslFiringStatus): string | null {
  if (isArea.value && (status === 'bounding-fire' || status === 'motion-fire')) {
    return 'Not with Area Target Type'
  }
  return null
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

const sameHexReason = computed(() =>
  reasonFor(
    'case-e',
    isArea.value
      ? 'Not with Area Target Type'
      : boreSighted.value
        ? 'Not with Bore-sighted location'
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

const dffReason = computed(() => {
  if (!targetMoving.value) return 'Requires a moving target'
  if (hazardous.value) return 'Not with Hazardous Movement (Case O)'
  return null
})

const targetMpReason = computed(() => {
  if (hazardous.value) return 'Not with Hazardous Movement (Case O)'
  if (!defensiveFirstFire.value) return 'Requires Defensive First Fire'
  return null
})

const ffnamReason = computed(() =>
  reasonFor(
    'case-j3',
    !isInfantry.value
      ? 'Applies only to moving Infantry'
      : hazardous.value
        ? 'Not with Hazardous Movement (Case O)'
        : sameHex.value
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
        : sameHex.value
          ? 'Not with fire within hex (Case E)'
          : !targetMoving.value
            ? 'Requires a moving Infantry target.'
            : !defensiveFirstFire.value
              ? 'Requires Defensive First Fire.'
              : null,
  ),
)

const hullDownReason = computed(() =>
  tem.value !== 0
    ? 'Not with TEM (choose one)'
    : deliberate.value
      ? 'Not with Deliberate Immobilization'
      : null,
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
  if (sameHex.value) {
    return reasonFor('case-m', 'Not with fire within hex (Case E)')
  }
  if (acquiredSelected.value) {
    return 'Not with Acquisition (choose one)'
  }
  return reasonFor('case-m', null)
})

const bypassTcaEqualReason = computed(() => reasonFor('bypass-tca-equal', null))

type OtherBooleanCondition =
  | 'overstacked'
  | 'encircled'
  | 'cx'
  | 'spottedFire'
  | 'bypassTcaChange'
  | 'bypassTcaEqual'
  | 'stun'
  | 'firerInOceanHeavySurf'
  | 'leadership'
  | 'vsOverstackedPersonnel'
  | 'vsMotorcyclist'
  | 'vsCavalry'
  | 'aerialUpperCliffCave'
  | 'vsWadingVehicle'
  | 'targetInOceanHeavySurf'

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

function setFiringStatus(status: AslFiringStatus): void {
  if (
    isArea.value &&
    (status === 'bounding-fire' || status === 'motion-fire')
  ) {
    return
  }
  conditions.value.firingStatus = status
  if (status === 'bounding-fire' || status === 'motion-fire') {
    conditions.value.caChanged = false
    conditions.value.caHexspines = 0
  }
  if (status === 'afph-stationary') {
    conditions.value.intensiveFire = false
  }
}

function setBoundingMp(value: AslBoundingMpSpent): void {
  conditions.value.boundingMpSpent = value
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

function setCaChanged(value: boolean): void {
  if (value && caReason.value !== null) return
  conditions.value.caChanged = value
  conditions.value.caHexspines = value ? Math.max(1, Math.trunc(caHexspines.value || 1)) : 0
}

function stepCaHexspines(delta: number): void {
  if (caReason.value !== null) return
  const next = Math.max(1, Math.trunc(caHexspines.value || 1) + delta)
  conditions.value.caChanged = true
  conditions.value.caHexspines = next
}

function onCaHexspinesInput(event: Event): void {
  if (caReason.value !== null) return
  const raw = (event.target as HTMLInputElement).value
  const parsed = Number(raw)
  conditions.value.caChanged = true
  conditions.value.caHexspines =
    raw.trim() === '' || !Number.isFinite(parsed)
      ? 1
      : Math.max(1, Math.trunc(parsed))
}

function setCaptured(value: boolean): void {
  conditions.value.captured = value
}

function setNonQualified(value: boolean): void {
  conditions.value.nonQualified = value
}

function setSameHex(value: boolean): void {
  if (value && sameHexReason.value !== null) return
  conditions.value.sameHex = value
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
  if (!value) {
    conditions.value.defensiveFirstFire = false
    conditions.value.ffnam = false
    conditions.value.ffmo = false
    conditions.value.targetMpSpent = 'other'
  }
}

function setDefensiveFirstFire(value: boolean): void {
  if (value && dffReason.value !== null) return
  conditions.value.defensiveFirstFire = value
  if (!value) {
    conditions.value.ffnam = false
    conditions.value.ffmo = false
    conditions.value.targetMpSpent = 'other'
  }
}

function setTargetMpSpent(value: AslTargetMpSpent): void {
  if (targetMpReason.value !== null) return
  conditions.value.targetMpSpent = value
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

function setHullDown(value: boolean): void {
  if (value && hullDownReason.value !== null) return
  conditions.value.hullDown = value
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
          v-for="status in FIRING_STATUSES"
          :key="status.id"
          type="button"
          :data-test="`firing-status-${status.id}`"
          :aria-pressed="conditions.firingStatus === status.id ? 'true' : 'false'"
          :disabled="firingStatusDisabled(status.id)"
          :title="firingStatusReason(status.id) ?? undefined"
          class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          :class="
            conditions.firingStatus === status.id
              ? 'border-primary bg-primary/15 text-foreground'
              : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
          "
          @click="setFiringStatus(status.id)"
        >
          {{ status.label }}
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
        class="mt-2 flex flex-wrap items-center gap-1"
      >
        <span class="text-[10px] font-medium text-muted-foreground">
          MP spent in continuous LOS
        </span>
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

        <div class="flex flex-wrap gap-1">
          <button
            type="button"
            data-test="condition-pinned"
            :aria-pressed="conditions.pinned ? 'true' : 'false'"
            :disabled="toggleDisabled(pinnedReason, pinned)"
            :title="pinnedReason ?? undefined"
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
            data-test="condition-buttoned-up"
            :aria-pressed="conditions.buttonedUp ? 'true' : 'false'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.buttonedUp
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setButtonedUp(!conditions.buttonedUp)"
          >
            Buttoned Up
          </button>
          <button
            type="button"
            data-test="condition-intensive-fire"
            :aria-pressed="conditions.intensiveFire ? 'true' : 'false'"
            :disabled="toggleDisabled(intensiveReason, intensiveFire)"
            :title="intensiveReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.intensiveFire
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setIntensiveFire(!conditions.intensiveFire)"
          >
            Intensive Fire
          </button>
          <button
            type="button"
            data-test="condition-in-firer-terrain"
            :aria-pressed="conditions.inFirerTerrain ? 'true' : 'false'"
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
          <button
            type="button"
            data-test="condition-captured"
            :aria-pressed="conditions.captured ? 'true' : 'false'"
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
            data-test="condition-non-qualified"
            :aria-pressed="conditions.nonQualified ? 'true' : 'false'"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
            :class="
              conditions.nonQualified
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setNonQualified(!conditions.nonQualified)"
          >
            Non-qualified
          </button>
          <button
            type="button"
            data-test="condition-same-hex"
            :aria-pressed="conditions.sameHex ? 'true' : 'false'"
            :disabled="toggleDisabled(sameHexReason, sameHex)"
            :title="sameHexReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.sameHex
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setSameHex(!conditions.sameHex)"
          >
            In target's hex
          </button>
        </div>

        <p
          v-if="sameHexReason && !sameHex"
          data-test="condition-same-hex-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ sameHexReason }}
        </p>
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

        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="condition-ca-changed"
            :aria-pressed="conditions.caChanged ? 'true' : 'false'"
            :disabled="toggleDisabled(caReason, conditions.caChanged)"
            :title="caReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.caChanged
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setCaChanged(!conditions.caChanged)"
          >
            CA changed
          </button>

          <div
            class="flex items-center gap-1"
            data-test="ca-hexspines"
          >
            <span class="text-[10px] text-muted-foreground">Hexspines</span>
            <button
              type="button"
              data-test="ca-hexspines-decrement"
              aria-label="Decrease hexspines changed"
              :disabled="caReason !== null"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepCaHexspines(-1)"
            >
              −
            </button>
            <input
              type="number"
              step="1"
              min="1"
              data-test="ca-hexspines-input"
              aria-label="Hexspines changed"
              :value="caHexspines"
              :disabled="caReason !== null"
              class="h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-45"
              @input="onCaHexspinesInput"
            />
            <button
              type="button"
              data-test="ca-hexspines-increment"
              aria-label="Increase hexspines changed"
              :disabled="caReason !== null"
              class="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-secondary text-xs font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
              @click="stepCaHexspines(1)"
            >
              +
            </button>
          </div>
        </div>
        <p
          v-if="caReason"
          data-test="condition-ca-changed-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ caReason }}
        </p>

        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            data-test="condition-deliberate-immobilization"
            :aria-pressed="conditions.deliberateImmobilization ? 'true' : 'false'"
            :disabled="toggleDisabled(caseGReason, deliberate)"
            :title="caseGReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.deliberateImmobilization
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setDeliberate(!conditions.deliberateImmobilization)"
          >
            Deliberate Immobilization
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
          <span class="text-[10px] font-medium text-muted-foreground">
            Other firer modifiers
          </span>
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
              data-test="condition-cx"
              :aria-pressed="conditions.cx ? 'true' : 'false'"
              title="CX, +1 (A.4.5.1)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.cx
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('cx', !conditions.cx)"
            >
              CX
            </button>
            <button
              type="button"
              data-test="condition-spotted-fire"
              :aria-pressed="conditions.spottedFire ? 'true' : 'false'"
              title="Spotted Fire, +2 (C.9.3.1)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.spottedFire
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('spottedFire', !conditions.spottedFire)"
            >
              Spotted Fire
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
            <button
              type="button"
              data-test="condition-leadership"
              :aria-pressed="conditions.leadership ? 'true' : 'false'"
              title="Leadership: base -1 DRM for one leader directing fire (+x; A.7.5.3.1)"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors"
              :class="
                conditions.leadership
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setOtherCondition('leadership', !conditions.leadership)"
            >
              Leadership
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
            data-test="condition-hull-down"
            :aria-pressed="conditions.hullDown ? 'true' : 'false'"
            :disabled="toggleDisabled(hullDownReason, hullDown)"
            :title="hullDownReason ?? undefined"
            class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="
              conditions.hullDown
                ? 'border-primary bg-primary/15 text-foreground'
                : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
            "
            @click="setHullDown(!conditions.hullDown)"
          >
            Hull Down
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
          v-if="hullDownReason && !hullDown"
          data-test="condition-hull-down-reason"
          class="text-[10px] leading-snug text-muted-foreground"
        >
          {{ hullDownReason }}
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

        <div
          v-if="conditions.targetMoving"
          class="flex flex-col gap-2 rounded border border-border/60 p-2"
        >
          <div class="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-test="condition-defensive-first-fire"
              :aria-pressed="conditions.defensiveFirstFire ? 'true' : 'false'"
              :disabled="toggleDisabled(dffReason, defensiveFirstFire)"
              :title="dffReason ?? undefined"
              class="inline-flex min-h-8 items-center justify-center rounded border px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="
                conditions.defensiveFirstFire
                  ? 'border-primary bg-primary/15 text-foreground'
                  : 'border-border bg-secondary text-muted-foreground hover:text-foreground'
              "
              @click="setDefensiveFirstFire(!conditions.defensiveFirstFire)"
            >
              Defensive First Fire
            </button>
          </div>

          <div
            v-if="targetType === 'vehicle'"
            data-test="target-mp-group"
            class="flex flex-col gap-1"
          >
            <span class="text-[10px] font-medium text-muted-foreground">
              MP spent in continuous LOS
            </span>
            <div class="flex flex-wrap gap-1">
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
                :title="targetMpReason ?? undefined"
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
            <p
              v-if="targetMpReason && !defensiveFirstFire"
              data-test="target-mp-reason"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              {{ targetMpReason }}
            </p>
          </div>

          <div
            v-if="isInfantry"
            data-test="infantry-movement-options"
            class="flex flex-col gap-1"
          >
            <div class="flex flex-wrap gap-1">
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
                FFNAM (non-assault movement)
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
                FFMO (open ground)
              </button>
            </div>
            <p
              v-if="ffnamReason && !conditions.ffnam"
              data-test="condition-ffnam-reason"
              class="text-[10px] leading-snug text-muted-foreground"
            >
              {{ ffnamReason }}
            </p>
          </div>
        </div>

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
                class="h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-45"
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
                class="h-8 w-12 rounded border border-input bg-background px-1 text-center text-xs tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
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
          <span class="text-[10px] font-medium text-muted-foreground">
            Other target modifiers
          </span>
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
      </section>
    </div>
  </div>
</template>
