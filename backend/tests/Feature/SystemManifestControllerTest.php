<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated request is rejected', function (): void {
    $system = System::factory()->create();

    getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertUnauthorized();
});

// ── manifest content ─────────────────────────────────────────────────────────

test('manifest returns all modules with their latest version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $moduleA = Module::factory()->for($system)->create(['name' => 'Core', 'sort_order' => 1]);
    $moduleB = Module::factory()->for($system)->create(['name' => 'Expansion', 'sort_order' => 2, 'slug' => 'expansion']);

    ModuleVersion::factory()->state(['module_id' => $moduleA->id])->released()->create(['version_string' => '1.0', 'released_at' => now()->subDays(2)]);
    $versionA2 = ModuleVersion::factory()->state(['module_id' => $moduleA->id])->released()->create(['version_string' => '2.0', 'released_at' => now()]);
    ModuleVersion::factory()->state(['module_id' => $moduleA->id])->create(['version_string' => '3.0', 'released_at' => null]);
    $versionB1 = ModuleVersion::factory()->state(['module_id' => $moduleB->id])->released()->create(['version_string' => '1.0', 'released_at' => now()->subDay()]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $modules = $response->json('data.modules');

    expect($modules)->toHaveCount(2);

    expect($modules[0]['module_id'])->toBe($moduleA->id)
        ->and($modules[0]['version_id'])->toBe($versionA2->id)
        ->and($modules[0]['version_string'])->toBe('2.0');

    expect($modules[1]['module_id'])->toBe($moduleB->id)
        ->and($modules[1]['version_id'])->toBe($versionB1->id)
        ->and($modules[1]['version_string'])->toBe('1.0');
});

test('manifest breaks equal released_at ties by created_at then id', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    $releasedAt = '2026-01-01 12:00:00';
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'version_string' => '1.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 10:00:00',
    ]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '2.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);
    $expected = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'version_string' => '3.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $moduleData = $response->json('data.modules.0');

    expect($moduleData['version_id'])->toBe($expected->id)
        ->and($moduleData['version_string'])->toBe('3.0');
});

test('manifest includes modules with no released version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $module = Module::factory()->for($system)->create(['name' => 'No Version', 'sort_order' => 1]);
    Module::factory()->for($system)->create(['name' => 'Unreleased', 'sort_order' => 2, 'slug' => 'unreleased']);
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '2.0',
        'released_at' => null,
    ]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $module = $response->json('data.modules.0');

    expect($module['version_id'])->toBeNull()
        ->and($module['version_string'])->toBeNull()
        ->and($module['released_at'])->toBeNull()
        ->and($module['revision'])->toBe(0)
        ->and($module['content'])->toBeNull();
});

test('manifest content URLs reference correct version ids', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '1.0']);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $content = $response->json('data.modules.0.content');

    expect($content['rules'])
        ->toStartWith('http')
        ->toContain($version->id)
        ->toContain('rules');

    expect($content['index'])
        ->toStartWith('http')
        ->toContain($version->id)
        ->toContain('index');

    expect($content['game-data'])
        ->toStartWith('http')
        ->toContain($version->id)
        ->toContain('game-data');
});

test('manifest returns 404 for unknown system', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    getJson('/api/systems/nonexistent-id/manifest')
        ->assertNotFound();
});

test('core module has type core in manifest', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Module::factory()->for($system)->create(['is_core' => true]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    expect($response->json('data.modules.0.type'))->toBe('core');
});

test('expansion module has type expansion in manifest', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Module::factory()->for($system)->create(['is_core' => false]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    expect($response->json('data.modules.0.type'))->toBe('expansion');
});

// ── manifest structure ────────────────────────────────────────────────────────

test('manifest response contains system_id and name', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create(['name' => 'Advanced Squad Leader']);
    Membership::factory()->for($user)->for($system)->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    expect($response->json('data.system_id'))->toBe($system->id)
        ->and($response->json('data.name'))->toBe('Advanced Squad Leader');
});

test('manifest modules include required fields', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '1.0']);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $response->assertJsonStructure([
        'data' => [
            'system_id',
            'name',
            'modules' => [
                [
                    'module_id',
                    'module_name',
                    'slug',
                    'type',
                    'version_id',
                    'version_string',
                    'released_at',
                    'revision',
                    'content',
                ],
            ],
        ],
    ]);
});

test('manifest returns modules ordered by sort_order', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Module::factory()->for($system)->create(['name' => 'Third', 'sort_order' => 3, 'slug' => 'third']);
    Module::factory()->for($system)->create(['name' => 'First', 'sort_order' => 1, 'slug' => 'first']);
    Module::factory()->for($system)->create(['name' => 'Second', 'sort_order' => 2, 'slug' => 'second']);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))
        ->assertSuccessful();

    $names = collect($response->json('data.modules'))->pluck('module_name')->all();
    expect($names)->toBe(['First', 'Second', 'Third']);
});

// ── query count ───────────────────────────────────────────────────────────────

test('manifest eager loads only each module latest released version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $released = Module::factory()->for($system)->create(['slug' => 'released', 'sort_order' => 1]);
    $unreleased = Module::factory()->for($system)->create(['slug' => 'unreleased', 'sort_order' => 2]);
    ModuleVersion::factory()->state(['module_id' => $released->id])->released()->create(['released_at' => now()->subDay()]);
    $latest = ModuleVersion::factory()->state(['module_id' => $released->id])->released()->create(['released_at' => now()]);
    ModuleVersion::factory()->state(['module_id' => $released->id])->create(['released_at' => null]);
    ModuleVersion::factory()->state(['module_id' => $unreleased->id])->create(['released_at' => null]);

    actingAs($user);

    $versionQueries = [];
    DB::listen(function (QueryExecuted $query) use (&$versionQueries): void {
        if (str_contains($query->sql, 'module_versions')) {
            $versionQueries[] = $query->sql;
        }
    });

    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))->assertSuccessful();

    expect($versionQueries)->toHaveCount(1)
        ->and(mb_strtolower($versionQueries[0]))
        ->toContain('released_at')
        ->toContain('is not null')
        ->toContain('max(')
        ->and($response->json('data.modules.0.version_id'))->toBe($latest->id)
        ->and($response->json('data.modules.1.version_id'))->toBeNull();
});

test('manifest query count stays flat as modules and versions grow', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $first = Module::factory()->for($system)->create(['slug' => 'first', 'sort_order' => 1]);
    ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create(['released_at' => now()->subDays(2)]);
    ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create(['released_at' => now()->subDay()]);

    actingAs($user);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
            $queries[] = $query->sql;
        }
    });

    getJson(sprintf('/api/systems/%s/manifest', $system->id))->assertSuccessful();
    $smallCount = count($queries);

    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create([
            'slug' => 'extra-'.$index,
            'sort_order' => $index + 1,
        ]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['released_at' => now()->subDays(2)]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['released_at' => now()->subDay()]);
    }

    $queries = [];
    $response = getJson(sprintf('/api/systems/%s/manifest', $system->id))->assertSuccessful();
    $largeCount = count($queries);

    $versionQueries = array_values(array_filter(
        $queries,
        fn (string $sql): bool => str_contains($sql, 'module_versions'),
    ));

    expect($response->json('data.modules'))->toHaveCount(5)
        ->and($versionQueries)->toHaveCount(1)
        ->and(mb_strtolower($versionQueries[0]))
        ->toContain('released_at')
        ->toContain('is not null')
        ->toContain('max(')
        ->and($largeCount)->toBe($smallCount);
});
