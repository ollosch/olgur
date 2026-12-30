<?php

declare(strict_types=1);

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
    getJson('/api/systems/discoverable')->assertUnauthorized();
});

// ── discoverable content ─────────────────────────────────────────────────────

test('returns only systems whose core module has a released version', function (): void {
    $user = User::factory()->create();

    $released = System::factory()->create(['name' => 'Released Game', 'slug' => 'released-game']);
    $releasedCore = Module::factory()->for($released)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $releasedCore->id])->released()->create();

    $unreleased = System::factory()->create(['name' => 'Unreleased Game', 'slug' => 'unreleased-game']);
    $unreleasedCore = Module::factory()->for($unreleased)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $unreleasedCore->id])->create();

    $expansionOnly = System::factory()->create(['name' => 'Expansion Only', 'slug' => 'expansion-only']);
    Module::factory()->for($expansionOnly)->core()->create();
    $expansion = Module::factory()->for($expansionOnly)->create();
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->released()->create();

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    $ids = collect($response->json('data'))->pluck('id')->all();

    expect($ids)->toBe([$released->id]);
});

test('includes a release summary of released modules', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create(['name' => 'Alpha Game', 'slug' => 'alpha-game']);
    $core = Module::factory()->for($system)->core()->create([
        'name' => 'Core',
        'slug' => 'core',
        'sort_order' => 0,
    ]);
    $releasedExpansion = Module::factory()->for($system)->create([
        'name' => 'Expansion One',
        'slug' => 'expansion-one',
        'sort_order' => 1,
    ]);
    $unreleasedExpansion = Module::factory()->for($system)->create([
        'name' => 'Expansion Two',
        'slug' => 'expansion-two',
        'sort_order' => 2,
    ]);

    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $releasedExpansion->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $unreleasedExpansion->id])->create();

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    $summary = $response->json('data.0.release_summary');

    expect($summary['released_module_count'])->toBe(2)
        ->and(collect($summary['released_modules'])->pluck('slug')->all())
        ->toBe(['core', 'expansion-one']);

    expect($summary['released_modules'][0])->toMatchArray([
        'id' => $core->id,
        'slug' => 'core',
        'name' => 'Core',
        'is_core' => true,
    ]);
});

test('excludes expansion modules that have only unreleased versions', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create(['name' => 'Core Released', 'slug' => 'core-released']);
    $core = Module::factory()->for($system)->core()->create([
        'name' => 'Core',
        'slug' => 'core',
        'sort_order' => 0,
    ]);
    $unreleasedExpansion = Module::factory()->for($system)->create([
        'name' => 'Unreleased Expansion',
        'slug' => 'unreleased-expansion',
        'sort_order' => 1,
    ]);
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $unreleasedExpansion->id])->create(['released_at' => null]);

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    expect($response->json('data'))->toHaveCount(1)
        ->and($response->json('data.0.id'))->toBe($system->id)
        ->and($response->json('data.0.release_summary.released_module_count'))->toBe(1)
        ->and(collect($response->json('data.0.release_summary.released_modules'))->pluck('slug')->all())
        ->toBe(['core']);
});

test('eager loads only each module latest released version for discoverable systems', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->create(['released_at' => null]);
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->create(['released_at' => null]);

    actingAs($user);

    $moduleVersionQueries = [];
    DB::listen(function (QueryExecuted $query) use (&$moduleVersionQueries): void {
        if (str_contains($query->sql, 'module_versions')) {
            $moduleVersionQueries[] = $query->sql;
        }
    });

    getJson('/api/systems/discoverable')->assertSuccessful();

    $eagerLoadQueries = array_values(array_filter(
        $moduleVersionQueries,
        fn (string $sql): bool => str_contains($sql, 'module_id') && str_contains($sql, ' in ('),
    ));

    expect($moduleVersionQueries)->not->toBeEmpty()
        ->and($eagerLoadQueries)->not->toBeEmpty();

    foreach ($eagerLoadQueries as $sql) {
        expect(mb_strtolower($sql))
            ->toContain('released_at')
            ->toContain('is not null')
            ->toContain('max(');
    }
});

test('discoverable query count stays flat as unreleased versions grow', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
            $queries[] = $query->sql;
        }
    });

    getJson('/api/systems/discoverable')->assertSuccessful();
    $smallCount = count($queries);

    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create(['slug' => 'extra-'.$index]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);
    }

    $queries = [];
    $response = getJson('/api/systems/discoverable')->assertSuccessful();
    $largeCount = count($queries);

    expect($response->json('data.0.release_summary.released_module_count'))->toBe(1)
        ->and($largeCount)->toBe($smallCount);
});

test('returns redacted systems without permissions or full config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    $response->assertJsonPath('data.0.id', $system->id)
        ->assertJsonStructure([
            'data' => [[
                'id',
                'slug',
                'name',
                'description',
                'cover_image',
                'release_summary' => ['released_module_count', 'released_modules'],
            ]],
        ])
        ->assertJsonMissingPath('data.0.permissions')
        ->assertJsonMissingPath('data.0.config');
});

test('returns the system cover image from config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create([
        'config' => ['cover_image' => 'https://example.com/cover.png'],
    ]);
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    expect($response->json('data.0.cover_image'))->toBe('https://example.com/cover.png');
});
