<?php

declare(strict_types=1);

use App\Models\GameDatum;
use App\Models\GameDatumVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\ModuleVersionReleaseNote;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Sequence;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->for($module)->released()->create();
    $url = str_replace(['{system}', '{module}', '{version}'], [$system->id, $module->id, $version->id], $path);

    $this->$method($url)->assertUnauthorized();
})->with([
    'index' => ['getJson',  '/api/systems/{system}/modules/{module}/versions'],
    'store' => ['postJson', '/api/systems/{system}/modules/{module}/versions'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns released versions for the module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    ModuleVersion::factory()->for($module)->released()->count(3)
        ->sequence(fn (Sequence $sequence): array => ['version_string' => '1.0.'.$sequence->index])
        ->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('index does not return unreleased versions', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    ModuleVersion::factory()->for($module)->create(['released_at' => null]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

test('index returns versions ordered by latest released_at first', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    ModuleVersion::factory()->for($module)->released()->create(['version_string' => '1.0.0', 'released_at' => now()->subDays(2)]);
    ModuleVersion::factory()->for($module)->released()->create(['version_string' => '3.0.0', 'released_at' => now()]);
    ModuleVersion::factory()->for($module)->released()->create(['version_string' => '2.0.0', 'released_at' => now()->subDay()]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    $versions = collect($response->json('data'))->pluck('version_string')->all();
    expect($versions)->toBe(['3.0.0', '2.0.0', '1.0.0']);
});

test('index breaks equal released_at ties by created_at then id', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $releasedAt = '2026-01-01 12:00:00';
    ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 10:00:00',
    ]);
    ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '2.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);
    ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'version_string' => '3.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    $versions = collect($response->json('data'))->pluck('version_string')->all();
    expect($versions)->toBe(['3.0.0', '2.0.0', '1.0.0']);
});

test('index does not return versions from other modules', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    ModuleVersion::factory()->for($other)->released()->count(2)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

test('index returns a standard paginated envelope with a default per_page of 25', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    ModuleVersion::factory()->for($module)->released()->count(3)
        ->sequence(fn (Sequence $sequence): array => ['version_string' => '2.0.'.$sequence->index])
        ->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    $response->assertJsonStructure([
        'data',
        'links' => ['first', 'last', 'prev', 'next'],
        'meta' => ['current_page', 'last_page', 'per_page', 'total'],
    ]);
    expect($response->json('meta'))->toMatchArray([
        'current_page' => 1,
        'last_page' => 1,
        'per_page' => 25,
        'total' => 3,
    ]);
});

test('index paginates versions and preserves query parameters in page links', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    foreach (range(1, 5) as $day) {
        ModuleVersion::factory()->for($module)->released()->create([
            'version_string' => '1.0.'.$day,
            'released_at' => now()->subDays(6 - $day),
        ]);
    }

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions?per_page=2&ignored=yes')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(2)
        ->and($response->json('meta'))->toMatchArray([
            'current_page' => 1,
            'last_page' => 3,
            'per_page' => 2,
            'total' => 5,
        ])
        ->and($response->json('links.next'))->toContain('page=2')
        ->and($response->json('links.next'))->toContain('per_page=2')
        ->and($response->json('links.next'))->toContain('ignored=yes');

    $secondPage = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions?page=2&per_page=2')
        ->assertSuccessful();

    expect(collect($secondPage->json('data'))->pluck('version_string')->all())->toBe(['1.0.3', '1.0.2']);
});

test('index clamps per_page to the maximum of 100', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions?per_page=500')
        ->assertSuccessful();

    expect($response->json('meta.per_page'))->toBe(100);
});

test('index rejects invalid per_page values consistently', function (string $perPage): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions?per_page='.$perPage)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['per_page']);
})->with([
    'zero' => ['0'],
    'negative' => ['-1'],
    'non-numeric' => ['many'],
    'fractional' => ['1.5'],
]);

test('a plain subscriber can list released versions with release notes and released_by', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->for($module)->released()->create([
        'version_string' => '1.0.0',
        'released_by' => $user->id,
    ]);
    ModuleVersionReleaseNote::factory()->for($version)->create([
        'entity_type' => 'rule',
        'entity_id' => '01j00000000000000000000000',
        'note' => 'Movement clarification.',
    ]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();

    $response->assertJsonPath('data.0.version_string', '1.0.0')
        ->assertJsonPath('data.0.released_by', $user->id)
        ->assertJsonPath('data.0.release_notes.0.entity_type', 'rule')
        ->assertJsonPath('data.0.release_notes.0.note', 'Movement clarification.');
});

test('a system admin can list released versions', function (): void {
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    ModuleVersion::factory()->for($module)->released()->create();

    actingAs($admin);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertSuccessful();
});

test('non-members and non-subscribers cannot list module versions or see release metadata', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $releasedBy = User::factory()->create();
    $version = ModuleVersion::factory()->for($module)->released()->create([
        'version_string' => '1.0.0',
        'released_by' => $releasedBy->id,
    ]);
    ModuleVersionReleaseNote::factory()->for($version)->create([
        'note' => 'Private release note.',
    ]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions')
        ->assertForbidden();

    expect($response->json())->not->toHaveKey('data')
        ->and($response->getContent())->not->toContain('Private release note.')
        ->and($response->getContent())->not->toContain($releasedBy->id);
});

// ── store ────────────────────────────────────────────────────────────────────

test('store publishes a new version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Initial release',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();

    $response->assertJsonPath('data.version_string', '1.0.0');
    $response->assertJsonPath('data.notes', 'Initial release');
    $response->assertJsonPath('data.module_id', $module->id);
    $response->assertJsonPath('data.released_by', $user->id);

    expect($response->json('data.released_at'))->not->toBeNull();
});

test('store snapshots rules including parent-child relationships', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    $parent = Rule::factory()->for($module)->create(['number' => '1', 'sort_order' => 1]);
    $child = Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 2, 'parent_id' => $parent->id]);

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Snapshot release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();

    $versionId = $response->json('data.id');

    $parentSnapshot = RuleVersion::query()
        ->where('module_version_id', $versionId)
        ->where('rule_id', $parent->id)
        ->first();

    $childSnapshot = RuleVersion::query()
        ->where('module_version_id', $versionId)
        ->where('rule_id', $child->id)
        ->first();

    expect($parentSnapshot)->not->toBeNull()
        ->and($parentSnapshot->number)->toBe('1')
        ->and($parentSnapshot->parent_id)->toBeNull()
        ->and($childSnapshot)->not->toBeNull()
        ->and($childSnapshot->number)->toBe('1.1')
        ->and($childSnapshot->parent_id)->toBe($parentSnapshot->id);
});

test('store snapshots index entries including parent-child relationships', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Alpha']);
    $child = IndexEntry::factory()->for($module)->create(['term' => 'Alpha sub', 'parent_id' => $parent->id]);

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Snapshot release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();

    $versionId = $response->json('data.id');

    $parentSnapshot = IndexEntryVersion::query()
        ->where('module_version_id', $versionId)
        ->where('index_entry_id', $parent->id)
        ->first();

    $childSnapshot = IndexEntryVersion::query()
        ->where('module_version_id', $versionId)
        ->where('index_entry_id', $child->id)
        ->first();

    expect($parentSnapshot)->not->toBeNull()
        ->and($parentSnapshot->term)->toBe('Alpha')
        ->and($parentSnapshot->parent_id)->toBeNull()
        ->and($childSnapshot)->not->toBeNull()
        ->and($childSnapshot->term)->toBe('Alpha sub')
        ->and($childSnapshot->parent_id)->toBe($parentSnapshot->id);
});

test('store snapshots game data through the kind adapter', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => 'vehicle',
        'slug' => 'pzib',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ]);

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Snapshot release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();

    $snapshot = GameDatumVersion::query()
        ->where('module_version_id', $response->json('data.id'))
        ->where('game_datum_id', $datum->id)
        ->sole();

    expect($snapshot->type->value)->toBe('vehicle')
        ->and($snapshot->slug)->toBe('pzib')
        ->and($snapshot->name)->toBe('PzKpfw IB')
        ->and($snapshot->content)->toBe(['name' => 'PzKpfw IB']);
});

test('store rejects an outdated draft revision with 409', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    $module->increment('draft_revision');

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Stale release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertStatus(409);

    expect(ModuleVersion::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('store rejects a proposed global rule number that conflicts with another module latest release', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);

    $otherVersion = ModuleVersion::factory()->for($other)->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $otherVersion->id,
        'number' => 'A.1',
    ]);

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Conflict release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertStatus(422);

    expect($response->json('message'))->toContain('A.1')
        ->and(ModuleVersion::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('store release conflicts follow the database collation for case variants', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    Rule::factory()->for($module)->create(['number' => 'a.1']);

    $otherVersion = ModuleVersion::factory()->for($other)->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $otherVersion->id,
        'number' => 'A.1',
    ]);

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Case-variant conflict.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertStatus(422);

    expect($response->json('message'))->toContain('A.1')
        ->and(ModuleVersion::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('store publishes a large rule set without hitting compound-select limits', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    Rule::factory()
        ->for($module)
        ->count(501)
        ->sequence(fn (Sequence $sequence): array => ['number' => 'R.'.$sequence->index])
        ->create();

    $otherVersion = ModuleVersion::factory()->for($other)->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $otherVersion->id,
        'number' => 'OTHER.1',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Large release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

test('store rejects a conflict inside a large rule set', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    Rule::factory()
        ->for($module)
        ->count(501)
        ->sequence(fn (Sequence $sequence): array => ['number' => 'R.'.$sequence->index])
        ->create();

    $otherVersion = ModuleVersion::factory()->for($other)->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $otherVersion->id,
        'number' => 'r.250',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Large conflicting release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertStatus(422);
});

test('store ignores superseded releases from another module when checking global rule numbers', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);

    $oldVersion = ModuleVersion::factory()->for($other)->released()->create(['released_at' => now()->subDay()]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $oldVersion->id,
        'number' => 'A.1',
    ]);
    $latestVersion = ModuleVersion::factory()->for($other)->released()->create(['released_at' => now()]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $latestVersion->id,
        'number' => 'B.1',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'No conflict with superseded release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

test('store ignores another module draft when checking released global rule numbers', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);
    Rule::factory()->for($other)->create(['number' => 'A.1']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Other module is unreleased.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

test('store allows global duplicates across latest releases for a local-number system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    Rule::factory()->for($module)->create(['number' => '1.1']);

    $otherVersion = ModuleVersion::factory()->for($other)->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $otherVersion->id,
        'number' => '1.1',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Local numbers may repeat.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

test('store requires version_string', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['version_string']);
});

test('store rejects oversize version metadata with 422', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => str_repeat('a', 256),
        'notes' => str_repeat('a', 65536),
        'expected_draft_revision' => 0,
        'release_notes' => [
            [
                'entity_type' => 'rule',
                'entity_id' => '01j00000000000000000000000',
                'note' => str_repeat('a', 65536),
            ],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['version_string', 'notes', 'release_notes.0.note']);
});

test('store rejects an unknown release note entity type', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Release.',
        'expected_draft_revision' => 0,
        'release_notes' => [
            [
                'entity_type' => 'bogus',
                'entity_id' => '01j00000000000000000000000',
                'note' => 'Unknown kind.',
            ],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['release_notes.0.entity_type']);
});

test('store rejects duplicate version_string within the same module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    ModuleVersion::factory()->for($module)->released()->create(['version_string' => '1.0.0']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['version_string']);
});

test('store allows same version_string in a different module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    ModuleVersion::factory()->for($moduleB)->released()->create(['version_string' => '1.0.0']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$moduleA->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'First release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

// ── Authorization ─────────────────────────────────────────────────────────────

test('regular user cannot publish a version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Initial release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertForbidden();
});

test('an editor cannot publish a version for a module they only subscribe to', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $edited = Module::factory()->for($system)->create();
    $subscribed = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($edited)->editor()->create();
    Subscription::factory()->for($user)->for($subscribed)->create(['editor' => false]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$subscribed->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Initial release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertForbidden();
});

test('system admin can publish a version', function (): void {
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $system->memberships()->create(['user_id' => $admin->id, 'admin' => true]);

    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Admin release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});

test('super_admin can publish a version', function (): void {
    $superAdmin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($superAdmin);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => 'Super admin release.',
        'expected_draft_revision' => 0,
        'release_notes' => [],
    ])->assertCreated();
});
