<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated request is rejected', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertUnauthorized();
});

// ── Access ───────────────────────────────────────────────────────────────────

test('a non-member can load a system presentation', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create([
        'name' => 'Public Game',
        'slug' => 'public-game',
        'description' => 'A game anyone can inspect.',
    ]);
    $core = Module::factory()->for($system)->core()->create([
        'name' => 'Core',
        'slug' => 'core',
        'sort_order' => 0,
    ]);
    ModuleVersion::factory()->state(['module_id' => $core->id])->create([
        'version_string' => '1.2.3',
        'released_at' => now(),
    ]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $response->assertJsonPath('data.id', $system->id)
        ->assertJsonPath('data.slug', 'public-game')
        ->assertJsonPath('data.name', 'Public Game')
        ->assertJsonPath('data.description', 'A game anyone can inspect.')
        ->assertJsonPath('data.modules.0.id', $core->id)
        ->assertJsonPath('data.modules.0.is_core', true)
        ->assertJsonPath('data.modules.0.released', true)
        ->assertJsonPath('data.modules.0.latest_released_version', '1.2.3');
});

test('a member can still load the presentation when the system is not publicly available', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();
    Membership::factory()->for($user)->for($system)->create();

    actingAs($user);

    getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();
});

test('a non-member receives not found for a system that is not publicly available', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->create(['released_at' => null]);

    actingAs($user);

    getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertNotFound();
});

test('an unknown system returns not found', function (): void {
    actingAs(User::factory()->create());

    getJson('/api/systems/01j00000000000000000000000/presentation')->assertNotFound();
});

// ── Redaction ────────────────────────────────────────────────────────────────

test('presentation exposes no permissions, config, drafts, or content', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $response->assertJsonMissingPath('data.permissions')
        ->assertJsonMissingPath('data.config')
        ->assertJsonMissingPath('data.modules.0.permissions')
        ->assertJsonMissingPath('data.modules.0.config')
        ->assertJsonMissingPath('data.modules.0.draft_revision')
        ->assertJsonMissingPath('data.modules.0.content')
        ->assertJsonMissingPath('data.memberships');
});

// ── Module release list ──────────────────────────────────────────────────────

/**
 * @return array{System, Module, Module, Module}
 */
function presentationSystemFixture(): array
{
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create([
        'name' => 'Core',
        'slug' => 'core',
        'sort_order' => 0,
    ]);
    $released = Module::factory()->for($system)->create([
        'name' => 'Released Expansion',
        'slug' => 'released-expansion',
        'sort_order' => 1,
    ]);
    $unreleased = Module::factory()->for($system)->create([
        'name' => 'Unreleased Expansion',
        'slug' => 'unreleased-expansion',
        'sort_order' => 2,
    ]);

    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create(['version_string' => '1.0.0']);
    ModuleVersion::factory()->state(['module_id' => $released->id])->released()->create(['version_string' => '0.5.0']);
    ModuleVersion::factory()->state(['module_id' => $unreleased->id])->create(['version_string' => '0.1.0']);

    return [$system, $core, $released, $unreleased];
}

test('presentation lists only released modules for non-members', function (): void {
    [$system] = presentationSystemFixture();
    $user = User::factory()->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $modules = $response->json('data.modules');

    expect($modules)->toHaveCount(2)
        ->and($modules[0])->toMatchArray([
            'slug' => 'core',
            'is_core' => true,
            'released' => true,
            'latest_released_version' => '1.0.0',
        ])
        ->and($modules[1])->toMatchArray([
            'slug' => 'released-expansion',
            'is_core' => false,
            'released' => true,
            'latest_released_version' => '0.5.0',
        ]);
});

test('members see every module with its release status', function (): void {
    [$system] = presentationSystemFixture();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $modules = $response->json('data.modules');

    expect($modules)->toHaveCount(3)
        ->and($modules[0])->toMatchArray([
            'slug' => 'core',
            'is_core' => true,
            'released' => true,
            'latest_released_version' => '1.0.0',
        ])
        ->and($modules[1])->toMatchArray([
            'slug' => 'released-expansion',
            'is_core' => false,
            'released' => true,
            'latest_released_version' => '0.5.0',
        ])
        ->and($modules[2])->toMatchArray([
            'slug' => 'unreleased-expansion',
            'is_core' => false,
            'released' => false,
            'latest_released_version' => null,
            'released_at' => null,
        ]);
});

test('presentation reports the latest released version', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->create([
        'version_string' => '0.9.0',
        'released_at' => now()->subDay(),
    ]);
    ModuleVersion::factory()->state(['module_id' => $core->id])->create([
        'version_string' => '1.1.0',
        'released_at' => now(),
    ]);

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $response->assertJsonPath('data.modules.0.latest_released_version', '1.1.0');
});

// ── Cover images ─────────────────────────────────────────────────────────────

test('presentation exposes system and module cover images', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create([
        'config' => ['cover_image' => 'https://example.com/system.png'],
    ]);
    $core = Module::factory()->for($system)->core()->create([
        'config' => ['cover_image' => 'https://example.com/core.png'],
    ]);
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $response->assertJsonPath('data.cover_image', 'https://example.com/system.png')
        ->assertJsonPath('data.modules.0.cover_image', 'https://example.com/core.png');
});

test('presentation returns null cover images when absent', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();

    actingAs($user);

    $response = getJson(sprintf('/api/systems/%s/presentation', $system->id))->assertSuccessful();

    $response->assertJsonPath('data.cover_image', null)
        ->assertJsonPath('data.modules.0.cover_image', null);
});
