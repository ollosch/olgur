<?php

declare(strict_types=1);

use App\Models\GameDatumVersion;
use App\Models\IndexEntryVersion;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Cache\Events\KeyWritten;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

function versionContentUrl(System $system, Module $module, ModuleVersion $version, string $kind): string
{
    return sprintf('/api/systems/%s/modules/%s/versions/%s/%s', $system->id, $module->id, $version->id, $kind);
}

function versionContentCacheKey(string $versionId, int $revision, string $kind): string
{
    return sprintf('version-content:%s:%d:%s', $versionId, $revision, $kind);
}

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    getJson(versionContentUrl($system, $module, $version, $kind))->assertUnauthorized();
})->with([
    'rules' => ['rules'],
    'index' => ['index'],
    'game-data' => ['game-data'],
]);

// ── happy paths (snapshot tables) ────────────────────────────────────────────

test('rules endpoint reads the rules snapshot table', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'number' => 'A.1',
        'title' => 'Movement',
        'content' => 'Infantry move one hex.',
        'sort_order' => 1,
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['number' => 'A.1'])
        ->assertJsonFragment(['title' => 'Movement'])
        ->assertJsonFragment(['content' => 'Infantry move one hex.']);
});

test('index endpoint reads the index snapshot table', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'term' => 'Firepower',
        'definition' => 'A measure of attack strength.',
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'index'))
        ->assertSuccessful()
        ->assertJsonFragment(['term' => 'Firepower'])
        ->assertJsonFragment(['module_id' => $module->id]);
});

test('game-data endpoint reads the game data snapshot table', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'name' => 'PzKpfw IB',
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'game-data'))
        ->assertSuccessful()
        ->assertJsonFragment(['name' => 'PzKpfw IB'])
        ->assertJsonFragment(['module_id' => $module->id]);
});

// ── complete arrays and deterministic ordering ──────────────────────────────

test('released content endpoints return all snapshot records as a bare array', function (string $kind): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    match ($kind) {
        'rules' => RuleVersion::factory()->count(3)->create(['module_version_id' => $version->id]),
        'index' => IndexEntryVersion::factory()->count(3)->create(['module_version_id' => $version->id]),
        'game-data' => GameDatumVersion::factory()->count(3)->create(['module_version_id' => $version->id]),
    };

    actingAs($user);

    $response = getJson(versionContentUrl($system, $module, $version, $kind))
        ->assertSuccessful();

    expect($response->json())->toHaveCount(3)
        ->and($response->json('links'))->toBeNull()
        ->and($response->json('meta'))->toBeNull();
})->with(['rules', 'index', 'game-data']);

test('released rules are ordered by sort_order then id', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'module_version_id' => $version->id,
        'number' => 'High Tie',
        'sort_order' => 10,
    ]);
    RuleVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'module_version_id' => $version->id,
        'number' => 'Low Tie',
        'sort_order' => 10,
    ]);
    RuleVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'module_version_id' => $version->id,
        'number' => 'First',
        'sort_order' => 1,
    ]);

    actingAs($user);

    $response = getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful();

    $numbers = collect($response->json())->pluck('number')->all();
    expect($numbers)->toBe(['First', 'Low Tie', 'High Tie']);
});

test('released index entries are ordered by term then id', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    IndexEntryVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'module_version_id' => $version->id,
        'term' => 'Shared',
    ]);
    IndexEntryVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'module_version_id' => $version->id,
        'term' => 'Shared',
    ]);
    IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'term' => 'Alpha',
    ]);

    actingAs($user);

    $response = getJson(versionContentUrl($system, $module, $version, 'index'))
        ->assertSuccessful();

    $terms = collect($response->json())->pluck('term')->all();
    expect($terms)->toBe(['Alpha', 'Shared', 'Shared'])
        ->and($response->json('1.id'))->toBe('01ARZ3NDEKTSV4RRFFQ69G5FAA')
        ->and($response->json('2.id'))->toBe('01ARZ3NDEKTSV4RRFFQ69G5FAM');
});

test('released game data is ordered by type then slug then id', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => 'vehicle',
        'slug' => 'alpha',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => 'table',
        'slug' => 'zulu',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => 'table',
        'slug' => 'alpha',
    ]);

    actingAs($user);

    $response = getJson(versionContentUrl($system, $module, $version, 'game-data'))
        ->assertSuccessful();

    $ordered = collect($response->json())
        ->map(fn (array $datum): string => $datum['type'].':'.$datum['slug'])
        ->all();
    expect($ordered)->toBe(['table:alpha', 'table:zulu', 'vehicle:alpha']);
});

// ── version belongs to module ────────────────────────────────────────────────

test('returns 404 when the version does not belong to the module', function (string $kind): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($moduleA)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $moduleB->id])->released()->create();

    actingAs($user);

    getJson(versionContentUrl($system, $moduleA, $version, $kind))->assertNotFound();
})->with([
    'rules' => ['rules'],
    'index' => ['index'],
    'game-data' => ['game-data'],
]);

// ── authorization ────────────────────────────────────────────────────────────

test('a subscriber can read released content', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))->assertSuccessful();
});

test('a system admin can read released content without a subscription', function (): void {
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($admin);

    getJson(versionContentUrl($system, $module, $version, 'rules'))->assertSuccessful();
});

test('a user without membership or subscription is forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))->assertForbidden();
});

test('an unreleased version is forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))->assertForbidden();
});

// ── cached payload has no user-specific data ─────────────────────────────────

test('released payload contains only snapshot content fields', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    $response = getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful();

    $response->assertJsonStructure([
        '*' => ['id', 'rule_id', 'module_id', 'module_version_id', 'parent_id', 'number', 'title', 'content', 'sort_order'],
    ])
        ->assertJsonFragment(['module_id' => $module->id]);
});

// ── cache lifetime and keys ──────────────────────────────────────────────────

test('released content is cached with a 24-hour TTL', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 2]);
    RuleVersion::factory()->create(['module_version_id' => $version->id]);

    $written = [];
    Event::listen(KeyWritten::class, function (KeyWritten $event) use (&$written): void {
        $written[] = $event;
    });

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))->assertSuccessful();

    expect($written)->toHaveCount(1)
        ->and($written[0]->key)->toBe(versionContentCacheKey($version->id, $version->revision, 'rules'))
        ->and($written[0]->seconds)->toBe(24 * 60 * 60);
});

test('released content cache hits avoid rereading the snapshot', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Cached content.',
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Cached content.']);

    RuleVersion::query()->update(['content' => 'Changed after caching.']);

    getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Cached content.']);

    expect(Cache::has(versionContentCacheKey($version->id, $version->revision, 'rules')))->toBeTrue();
});

test('released content cache keys are isolated by version, revision, and kind', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    $otherVersion = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);

    RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'number' => 'A.1',
    ]);
    IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'term' => 'Alpha',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'name' => 'Alpha',
    ]);
    RuleVersion::factory()->create([
        'module_version_id' => $otherVersion->id,
        'number' => 'B.1',
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['number' => 'A.1']);
    getJson(versionContentUrl($system, $module, $version, 'index'))
        ->assertSuccessful()
        ->assertJsonFragment(['term' => 'Alpha']);
    getJson(versionContentUrl($system, $module, $version, 'game-data'))
        ->assertSuccessful()
        ->assertJsonFragment(['name' => 'Alpha']);
    getJson(versionContentUrl($system, $module, $otherVersion, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['number' => 'B.1']);

    expect(Cache::has(versionContentCacheKey($version->id, 0, 'rules')))->toBeTrue()
        ->and(Cache::has(versionContentCacheKey($version->id, 0, 'index')))->toBeTrue()
        ->and(Cache::has(versionContentCacheKey($version->id, 0, 'game-data')))->toBeTrue()
        ->and(Cache::has(versionContentCacheKey($otherVersion->id, 0, 'rules')))->toBeTrue()
        ->and(Cache::has(versionContentCacheKey($otherVersion->id, 0, 'index')))->toBeFalse()
        ->and(Cache::has(versionContentCacheKey($otherVersion->id, 0, 'game-data')))->toBeFalse()
        ->and(Cache::has(versionContentCacheKey($version->id, 1, 'rules')))->toBeFalse();
});

test('a new revision misses the previous revision cache and serves updated content', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'First revision.',
    ]);

    actingAs($user);

    getJson(versionContentUrl($system, $module, $version, 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'First revision.']);

    $version->increment('revision');
    RuleVersion::query()->update(['content' => 'Second revision.']);

    getJson(versionContentUrl($system, $module, $version->fresh(), 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Second revision.']);

    expect(Cache::has(versionContentCacheKey($version->id, 0, 'rules')))->toBeTrue()
        ->and(Cache::has(versionContentCacheKey($version->id, 1, 'rules')))->toBeTrue();
});
