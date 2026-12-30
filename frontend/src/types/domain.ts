import type { TerrainChartPreferenceState } from '@/tools/terrain-chart/types'

export interface User {
  id: string
  name: string
  email: string
  email_verified_at?: string | null
  super_admin: boolean
  created_at: string
  updated_at: string
}

export interface Subscription {
  id: string
  module_id: string
  user_id: string
  editor: boolean
}

export interface AdminMembership {
  id: string
  system_id: string
  user_id: string
  admin: boolean
  proofreader: boolean
  created_at: string
  updated_at: string
}

export interface MembershipWithUser extends AdminMembership {
  user_name: string
  user_email: string
}

export interface SubscriptionWithUser extends Subscription {
  user_name: string
  user_email: string
}

export interface SystemConfig {
  global_rule_numbers: boolean
  toc_depth: number
  proofread_threshold: number
  cover_image: string | null
  collapse_examples: boolean
  show_images: boolean
}

export interface SystemPermissions {
  'system.manage': boolean
  'membership.manage': boolean
  'module.create': boolean
}

export interface ModulePermissions {
  'module.update': boolean
  'module.delete': boolean
  'content.view_draft': boolean
  'content.view_released': boolean
  'content.edit': boolean
  'content.proofread': boolean
  'version.publish': boolean
  'version.amend_latest': boolean
  'subscription.manage': boolean
}

export interface System {
  id: string
  slug: string
  name: string
  description: string | null
  config: SystemConfig | null
  permissions: SystemPermissions
  created_at: string
  updated_at: string
}

export interface Module {
  id: string
  system_id: string
  slug: string
  name: string
  description: string | null
  config: Record<string, unknown> | null
  is_core: boolean
  sort_order: number
  draft_revision: number
  permissions: ModulePermissions
  created_at: string
  updated_at: string
}

export interface UpdateModuleRequest {
  name: string
  description: string
  config: Record<string, unknown>
  sort_order: number
}

export interface UpdateSystemRequest {
  name: string
  description: string
  config: SystemConfig
}

export interface ReleasedModuleSummary {
  id: string
  slug: string
  name: string
  is_core: boolean
}

export interface SystemReleaseSummary {
  released_module_count: number
  released_modules: ReleasedModuleSummary[]
}

export interface DiscoverableSystem {
  id: string
  slug: string
  name: string
  description: string | null
  cover_image: string | null
  release_summary: SystemReleaseSummary
  created_at: string
  updated_at: string
}

export interface PresentationModule {
  id: string
  slug: string
  name: string
  description: string | null
  cover_image: string | null
  is_core: boolean
  sort_order: number
  released: boolean
  latest_released_version: string | null
  released_at: string | null
}

export interface PresentationSystem {
  id: string
  slug: string
  name: string
  description: string | null
  cover_image: string | null
  modules: PresentationModule[]
}

export type ContentMode = 'draft' | 'release'

export interface BookmarkEntry {
  type: 'rule'
  id: string
  mode: ContentMode
  label: string
  sublabel: string | null
}

export interface UserSubscription {
  id: string
  editor: boolean
}

export type QuickslotDigit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

export interface QuickslotBinding {
  type: 'tool' | 'table'
  target: string
}

export type QuickslotBindings = Partial<Record<QuickslotDigit, QuickslotBinding>>

export interface MembershipConfig {
  bookmarks?: BookmarkEntry[]
  sop?: { hidden_topics?: string[] }
  terrain_chart?: TerrainChartPreferenceState
  quickslots?: QuickslotBindings
  selected_module_id?: string | null
}

export interface Membership extends AdminMembership {
  config: MembershipConfig | null
}

export interface Rule {
  id: string
  rule_id?: string
  module_id: string
  parent_id: string | null
  number: string
  title: string
  content: string
  sort_order: number
  created_at: string
  updated_at: string
}

export interface IndexEntryRelations {
  rule_refs?: string[]
  see_also?: string[]
}

export interface IndexEntry {
  id: string
  index_entry_id?: string
  module_id: string
  parent_id: string | null
  term: string
  definition: string
  notes: string | null
  relations: IndexEntryRelations | null
  created_at: string
  updated_at: string
}

export interface GameDatum {
  id: string
  game_datum_id?: string
  module_id: string
  type: 'sop' | 'table' | 'ordnance' | 'vehicle' | 'formation'
  slug: string
  name: string
  content: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type ProofreadEntityType = 'rule' | 'index_entry' | 'game_datum'

export type ProofreadStatusKey = `${ProofreadEntityType}:${string}`

export interface ProofreadEntityStatus {
  count: number
  me: boolean
}

export interface ProofreadStatus {
  threshold: number
  proofreads: Record<ProofreadStatusKey, ProofreadEntityStatus>
}

export interface ManifestContent {
  rules: string
  index: string
  'game-data': string
}

export interface ManifestEntry {
  module_id: string
  version_id: string | null
  version_string: string | null
  released_at: string | null
  revision: number
  content: ManifestContent | null
}

export interface AmendVersionRequest {
  entity_type: 'rule' | 'index_entry' | 'game_datum'
  entity_id: string
  expected_revision: number
  content: Record<string, unknown>
}

export type DraftChangeClassification = 'semantic' | 'typo'

export type DraftChangeType = 'create' | 'update' | 'delete'

export interface ModuleDraftChange {
  id: string
  module_id: string
  module_version_id: string | null
  entity_type: 'rule' | 'index_entry' | 'game_datum'
  entity_id: string
  change_type: DraftChangeType
  classification: DraftChangeClassification
  content_before: Record<string, unknown> | null
  content_after: Record<string, unknown> | null
  changed_by: string
  changed_at: string
}

export interface ReleaseNote {
  entity_type: 'rule' | 'index_entry' | 'game_datum'
  entity_id: string
  note: string
}

export interface CreateVersionPayload {
  version_string: string
  notes: string
  expected_draft_revision: number
  release_notes: ReleaseNote[]
}

// -- API Response Wrappers --
export interface ApiResource<T> {
  data: T
}

export interface ApiCollection<T> {
  data: T[]
}

/** Laravel pagination metadata returned alongside paginated collection pages. */
export interface ApiPaginationMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

/** Laravel pagination links; `next` is null on the last page. */
export interface ApiPaginationLinks {
  first?: string | null
  last?: string | null
  prev?: string | null
  next: string | null
}

/**
 * Standard paginated collection envelope (`data`, `links`, `meta`). Some
 * endpoints add sibling top-level fields (for example `draft_revision` on
 * draft-changes responses).
 */
export interface ApiPaginatedCollection<T> extends ApiCollection<T> {
  links: ApiPaginationLinks
  meta: ApiPaginationMeta
}

// -- Requests --
export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  name: string
  email: string
  password: string
  password_confirmation: string
}

export interface ResetPasswordRequest {
  email: string
}

export interface UpdatePasswordRequest {
  password: string
  password_confirmation: string
}

export interface UpdateProfileRequest {
  name: string
  email: string
  current_password?: string
}

export interface CreateSystemRequest {
  name: string
  slug: string
  description: string
  config: {
    global_rule_numbers: boolean
    toc_depth: number
  }
}

export interface CreateModuleRequest {
  name: string
  slug: string
  is_core: boolean
  description: string
  config: Record<string, unknown>
  sort_order: number
}

export interface UpdateIndexEntryRequest {
  parent_id: string | null
  term: string
  definition: string
  notes: string
  relations: {
    rule_refs: string[]
    see_also: string[]
  }
}

export interface CreateRuleRequest {
  number: string
  title: string
  content: string
  parent_id: string | null
  sort_order: number
}

export interface UpdateRuleRequest {
  number: string
  title: string
  content: string
  parent_id: string | null
  sort_order: number
}

export type RuleDeletionMode = 're_parent' | 'recursive'

export interface BrokenReference {
  module: string
  location: string
  kind: 'rule' | 'index'
  reference: string
  reason: 'unknown_number' | 'unknown_slug' | 'reversed_range' | 'invalid_range'
}
