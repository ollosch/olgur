<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;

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
    ModuleVersion::factory()->for($releasedCore)->released()->create();

    $unreleased = System::factory()->create(['name' => 'Unreleased Game', 'slug' => 'unreleased-game']);
    $unreleasedCore = Module::factory()->for($unreleased)->core()->create();
    ModuleVersion::factory()->for($unreleasedCore)->create();

    $expansionOnly = System::factory()->create(['name' => 'Expansion Only', 'slug' => 'expansion-only']);
    Module::factory()->for($expansionOnly)->core()->create();
    $expansion = Module::factory()->for($expansionOnly)->create();
    ModuleVersion::factory()->for($expansion)->released()->create();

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

    ModuleVersion::factory()->for($core)->released()->create();
    ModuleVersion::factory()->for($releasedExpansion)->released()->create();
    ModuleVersion::factory()->for($unreleasedExpansion)->create();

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

test('returns redacted systems without permissions or full config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->for($core)->released()->create();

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
    ModuleVersion::factory()->for($core)->released()->create();

    actingAs($user);

    $response = getJson('/api/systems/discoverable')->assertSuccessful();

    expect($response->json('data.0.cover_image'))->toBe('https://example.com/cover.png');
});
