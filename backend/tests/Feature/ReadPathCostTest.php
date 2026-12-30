<?php

declare(strict_types=1);

use App\Models\GameDatumVersion;
use App\Models\IndexEntryVersion;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Proofread;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Services\RuleNumberIntegrity;
use Illuminate\Support\Facades\Cache;
use Tests\Support\QueryCounter;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;

// ── System and module listings (permission-map batching) ────────────────────

test('system listing query count stays flat as systems grow', function (): void {
    $user = User::factory()->create();
    $first = System::factory()->create();
    Membership::factory()->for($user)->for($first)->create();
    actingAs($user);

    $queries = new QueryCounter();

    getJson('/api/systems')->assertSuccessful()->assertJsonCount(1, 'data');
    $smallCount = $queries->count();

    foreach (range(1, 4) as $index) {
        $system = System::factory()->create(['slug' => 'extra-system-'.$index]);
        Membership::factory()->for($user)->for($system)->create();
    }

    $queries->reset();
    getJson('/api/systems')->assertSuccessful()->assertJsonCount(5, 'data');
    $largeCount = $queries->count();

    expect($largeCount)->toBe($smallCount);
});

test('module listing query count stays flat as modules grow', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    Subscription::factory()->for($user)->for($core)->create(['editor' => false]);
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    $unreleased = Module::factory()->for($system)->create(['slug' => 'unreleased', 'sort_order' => 99]);
    Subscription::factory()->for($user)->for($unreleased)->create(['editor' => false]);
    ModuleVersion::factory()->state(['module_id' => $unreleased->id])->create(['released_at' => null]);

    actingAs($user);

    $queries = new QueryCounter();

    $smallResponse = getJson('/api/systems/'.$system->id.'/modules')
        ->assertSuccessful()
        ->assertJsonCount(2, 'data');
    $modules = collect($smallResponse->json('data'))->keyBy('id');
    expect($modules[$core->id]['permissions']['content.view_released'])->toBeTrue()
        ->and($modules[$unreleased->id]['permissions']['content.view_released'])->toBeFalse();
    $smallCount = $queries->count();

    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create([
            'slug' => 'extra-module-'.$index,
            'sort_order' => $index,
        ]);
        Subscription::factory()->for($user)->for($module)->create(['editor' => false]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    }

    $queries->reset();
    getJson('/api/systems/'.$system->id.'/modules')->assertSuccessful()->assertJsonCount(6, 'data');
    $largeCount = $queries->count();

    expect($largeCount)->toBe($smallCount);
});

// ── Manifest latest-version batching ────────────────────────────────────────

test('manifest query count stays flat as modules and versions grow', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $first = Module::factory()->for($system)->create(['slug' => 'first', 'sort_order' => 1]);
    ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create(['released_at' => now()->subDays(2)]);
    $latest = ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create(['released_at' => now()->subDay()]);
    actingAs($user);

    $queries = new QueryCounter();

    $smallResponse = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful()
        ->assertJsonCount(1, 'data.modules')
        ->assertJsonPath('data.modules.0.version_id', $latest->id);
    $smallCount = $queries->count();
    $smallVersionQueries = $queries->matching(fn (string $sql): bool => str_contains($sql, 'module_versions'));

    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create([
            'slug' => 'extra-'.$index,
            'sort_order' => $index + 1,
        ]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['released_at' => now()->subDays(2)]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['released_at' => now()->subDay()]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
    }

    $queries->reset();
    getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful()
        ->assertJsonCount(5, 'data.modules');
    $largeCount = $queries->count();
    $largeVersionQueries = $queries->matching(fn (string $sql): bool => str_contains($sql, 'module_versions'));

    expect($smallVersionQueries)->toHaveCount(1)
        ->and($largeVersionQueries)->toHaveCount(1)
        ->and($largeCount)->toBe($smallCount);
});

// ── Discoverable systems released-only eager load ──────────────────────────

test('discoverable query count stays flat and eager load excludes unreleased versions', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->create(['released_at' => null]);
    actingAs($user);

    $queries = new QueryCounter();

    getJson('/api/systems/discoverable')
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.release_summary.released_module_count', 1);
    $smallCount = $queries->count();
    $smallVersionQueries = $queries->matching(fn (string $sql): bool => str_contains($sql, 'module_versions'));

    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create(['slug' => 'extra-'.$index]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
    }

    $otherSystem = System::factory()->create();
    $otherCore = Module::factory()->for($otherSystem)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $otherCore->id])->released()->create();

    $queries->reset();
    getJson('/api/systems/discoverable')
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.release_summary.released_module_count', 1)
        ->assertJsonPath('data.1.release_summary.released_module_count', 1);
    $largeCount = $queries->count();
    $largeVersionQueries = $queries->matching(fn (string $sql): bool => str_contains($sql, 'module_versions'));

    expect($smallVersionQueries)->not->toBeEmpty()
        ->and($largeVersionQueries)->toHaveCount(count($smallVersionQueries))
        ->and($largeCount)->toBe($smallCount);
});

// ── System lint authorization/policy ────────────────────────────────────────

test('system lint query count stays flat as modules grow', function (string $role): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true, 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'See {{L:9.9}}.']);

    $user = User::factory()->create();

    if ($role === 'admin') {
        Membership::factory()->for($user)->for($system)->admin()->create();
    } elseif ($role === 'editor') {
        Subscription::factory()->for($user)->for($core)->editor()->create();
    } else {
        Subscription::factory()->for($user)->for($core)->create();
    }

    actingAs($user);

    $queries = new QueryCounter();

    $smallResponse = getJson(sprintf('/api/systems/%s/lint', $system->id));
    $smallCount = $queries->count();
    $smallStatus = $smallResponse->status();

    foreach (range(2, 5) as $sortOrder) {
        $extra = Module::factory()->for($system)->create([
            'slug' => 'extra-'.$sortOrder,
            'sort_order' => $sortOrder,
        ]);
        Rule::factory()->for($extra)->create([
            'number' => $sortOrder.'.1',
            'content' => 'Clean.',
        ]);
    }

    $queries->reset();
    $largeResponse = getJson(sprintf('/api/systems/%s/lint', $system->id));
    $largeCount = $queries->count();

    expect($largeResponse->status())->toBe($smallStatus)
        ->and($largeCount)->toBe($smallCount);

    if ($role === 'non-editor') {
        expect($smallStatus)->toBe(403);
    } else {
        expect($smallStatus)->toBe(200)
            ->and($largeResponse->json('data'))->toBe($smallResponse->json('data'))
            ->and($smallResponse->json('data'))->toHaveCount(1);
    }
})->with(['admin', 'editor', 'non-editor']);

// ── Rule-number conflicts against latest releases ───────────────────────────

test('rule-number conflict query count stays flat as sibling modules grow', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $sibling = Module::factory()->for($system)->create();
    $siblingVersion = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $siblingVersion->id,
        'number' => 'A.1',
    ]);
    $integrity = resolve(RuleNumberIntegrity::class);

    $queries = new QueryCounter();

    $smallConflicts = $integrity->conflictsWithLatestReleases($module, ['A.1']);
    $smallCount = $queries->count();

    foreach (range(1, 4) as $index) {
        $extraSibling = Module::factory()->for($system)->create();
        $extraVersion = ModuleVersion::factory()->state(['module_id' => $extraSibling->id])->released()->create();
        RuleVersion::factory()->create([
            'rule_id' => null,
            'module_version_id' => $extraVersion->id,
            'number' => 'B.'.$index,
        ]);
    }

    $queries->reset();
    $largeConflicts = $integrity->conflictsWithLatestReleases($module, ['A.1', 'B.1']);
    $largeCount = $queries->count();

    expect($smallConflicts)->toBe(['A.1'])
        ->and($largeConflicts)->toEqualCanonicalizing(['A.1', 'B.1'])
        ->and($largeCount)->toBe($smallCount);
});

// ── Proofread status aggregation ────────────────────────────────────────────

test('proofread status query count stays flat as rows and users grow', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $me = User::factory()->create();
    Membership::factory()->for($me)->for($system)->admin()->create();
    $other = User::factory()->create();

    foreach ([$me, $other] as $reader) {
        Proofread::query()->create([
            'user_id' => $reader->id,
            'system_id' => $system->id,
            'entity_type' => 'rule',
            'entity_id' => $rule->id,
        ]);
    }

    actingAs($me);

    $queries = new QueryCounter();

    getJson(sprintf('/api/systems/%s/proofreads', $system->id))
        ->assertOk()
        ->assertJsonPath('data.threshold', 3)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 2)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);
    $smallCount = $queries->count();

    $extraReaders = User::factory()->count(3)->create();
    $extraRules = Rule::factory()->for($module)->count(4)->create();

    foreach ($extraRules as $extraRule) {
        foreach ($extraReaders as $reader) {
            Proofread::query()->create([
                'user_id' => $reader->id,
                'system_id' => $system->id,
                'entity_type' => 'rule',
                'entity_id' => $extraRule->id,
            ]);
        }
    }

    $queries->reset();
    getJson(sprintf('/api/systems/%s/proofreads', $system->id))
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$extraRules->first()->id.'.count', 3)
        ->assertJsonPath('data.proofreads.rule:'.$extraRules->first()->id.'.me', false);
    $largeCount = $queries->count();

    expect($largeCount)->toBe($smallCount);
});

// ── Version content cache read and back-edit flow ───────────────────────────

test('released content read query count stays flat as rows and modules grow', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $version->id,
        'content' => 'Original.',
    ]);
    actingAs($user);

    $url = sprintf('/api/systems/%s/modules/%s/versions/%s/rules', $system->id, $module->id, $version->id);

    $queries = new QueryCounter();

    $smallResponse = getJson($url)->assertSuccessful();
    $smallMissCount = $queries->count();
    expect($smallResponse->json())->toHaveCount(1);

    Cache::flush();

    RuleVersion::factory()->count(5)->create([
        'rule_id' => null,
        'module_version_id' => $version->id,
    ]);

    foreach (range(1, 3) as $index) {
        $extraModule = Module::factory()->for($system)->create(['slug' => 'extra-'.$index]);
        ModuleVersion::factory()->state(['module_id' => $extraModule->id])->released()->create();
    }

    $queries->reset();
    $largeResponse = getJson($url)->assertSuccessful();
    $largeMissCount = $queries->count();
    expect($largeResponse->json())->toHaveCount(6);

    $queries->reset();
    getJson($url)->assertSuccessful();
    $smallHitCount = $queries->count();
    expect(Cache::has(sprintf('version-content:%s:0:rules', $version->id)))->toBeTrue();

    foreach (range(4, 6) as $index) {
        $extraModule = Module::factory()->for($system)->create(['slug' => 'extra-'.$index]);
        ModuleVersion::factory()->state(['module_id' => $extraModule->id])->released()->create();
    }

    $queries->reset();
    getJson($url)->assertSuccessful();
    $largeHitCount = $queries->count();

    expect($largeMissCount)->toBe($smallMissCount)
        ->and($largeHitCount)->toBe($smallHitCount);
});

test('back-edit flow forgets superseded cache and keeps query count flat', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    $rule = RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $version->id,
        'content' => 'Original content.',
    ]);
    IndexEntryVersion::factory()->create([
        'index_entry_id' => null,
        'module_version_id' => $version->id,
    ]);
    GameDatumVersion::factory()->create([
        'game_datum_id' => null,
        'module_version_id' => $version->id,
    ]);
    actingAs($user);

    $contentUrl = fn (string $kind): string => sprintf(
        '/api/systems/%s/modules/%s/versions/%s/%s',
        $system->id,
        $module->id,
        $version->id,
        $kind,
    );
    $amendUrl = sprintf('/api/systems/%s/modules/%s/versions/%s/amend', $system->id, $module->id, $version->id);
    $cacheKey = fn (int $revision, string $kind): string => sprintf(
        'version-content:%s:%d:%s',
        $version->id,
        $revision,
        $kind,
    );

    foreach (['rules', 'index', 'game-data'] as $kind) {
        getJson($contentUrl($kind))->assertSuccessful();
        expect(Cache::has($cacheKey(0, $kind)))->toBeTrue();
    }

    $queries = new QueryCounter();

    patchJson($amendUrl, [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Corrected once.'],
    ])->assertSuccessful()->assertJsonPath('data.revision', 1);
    $smallAmendCount = $queries->count();

    foreach (['rules', 'index', 'game-data'] as $kind) {
        expect(Cache::has($cacheKey(0, $kind)))->toBeFalse();
        getJson($contentUrl($kind))->assertSuccessful();
        expect(Cache::has($cacheKey(1, $kind)))->toBeTrue();
    }

    getJson($contentUrl('rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Corrected once.']);

    RuleVersion::factory()->count(5)->create([
        'rule_id' => null,
        'module_version_id' => $version->id,
    ]);

    foreach (range(1, 3) as $index) {
        $extraModule = Module::factory()->for($system)->create(['slug' => 'extra-'.$index]);
        $extraVersion = ModuleVersion::factory()->state(['module_id' => $extraModule->id])->released()->create();
        RuleVersion::factory()->create([
            'rule_id' => null,
            'module_version_id' => $extraVersion->id,
        ]);
    }

    $queries->reset();
    patchJson($amendUrl, [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'expected_revision' => 1,
        'content' => ['content' => 'Corrected twice.'],
    ])->assertSuccessful()->assertJsonPath('data.revision', 2);
    $largeAmendCount = $queries->count();

    foreach (['rules', 'index', 'game-data'] as $kind) {
        expect(Cache::has($cacheKey(1, $kind)))->toBeFalse();
    }

    expect($largeAmendCount)->toBe($smallAmendCount)
        ->and(Cache::has($cacheKey(0, 'rules')))->toBeFalse();

    getJson($contentUrl('rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Corrected twice.']);

    expect(Cache::has($cacheKey(2, 'rules')))->toBeTrue();
});
