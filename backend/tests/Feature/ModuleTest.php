<?php

declare(strict_types=1);

use App\Data\ModuleConfig;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

test('a module can be created with factory defaults', function (): void {
    $module = Module::factory()->create();

    expect($module->id)->toBeString()
        ->and($module->slug)->toBeString()
        ->and($module->name)->toBeString()
        ->and($module->is_core)->toBeFalse()
        ->and($module->config)->toBeInstanceOf(ModuleConfig::class)
        ->and($module->config->toArray())->toBe([]);
});

test('module uses ulid primary key', function (): void {
    $module = Module::factory()->create();

    expect($module->id)->toBeString()->toHaveLength(26);
});

test('module slug is unique per system', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['slug' => 'core']);

    expect(fn () => Module::factory()->for($system)->create(['slug' => 'core']))
        ->toThrow(QueryException::class);
});

test('same slug is allowed across different systems', function (): void {
    Module::factory()->create(['slug' => 'core']);
    $other = Module::factory()->create(['slug' => 'core']);

    expect($other->exists)->toBeTrue();
});

test('a system cannot hold two core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    expect(fn () => Module::factory()->for($system)->create([
        'slug' => 'second-core',
        'is_core' => true,
    ]))->toThrow(QueryException::class);
});

test('a system can hold many non-core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create();
    Module::factory()->for($system)->create();

    expect($system->modules()->count())->toBe(2);
});

test('different systems may each have one core module', function (): void {
    $first = System::factory()->create();
    $second = System::factory()->create();
    $firstCore = Module::factory()->for($first)->core()->create();
    $secondCore = Module::factory()->for($second)->core()->create();

    expect($first->coreModule()?->id)->toBe($firstCore->id)
        ->and($second->coreModule()?->id)->toBe($secondCore->id);
});

test('module config retains arbitrary values', function (): void {
    $module = Module::factory()->create([
        'config' => [
            'display' => ['theme' => 'dark'],
        ],
    ]);
    $module->refresh();

    expect($module->config->toArray())->toBe([
        'display' => ['theme' => 'dark'],
    ]);
});

test('module is_core is cast to boolean', function (): void {
    $module = Module::factory()->core()->create();

    expect($module->is_core)->toBeBool()->toBeTrue();
});

test('module belongs to a system', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->system->id)->toBe($system->id);
});

test('system has many modules ordered by sort_order', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['sort_order' => 10, 'slug' => 'expansion']);
    Module::factory()->for($system)->create(['sort_order' => 0, 'slug' => 'core']);

    $slugs = $system->modules->pluck('slug')->all();

    expect($slugs)->toBe(['core', 'expansion']);
});

test('deleting a system cascades to its modules', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $system->delete();

    expect(Module::query()->find($module->id))->toBeNull();
});

// ── Module::sop ──────────────────────────────────────────────────────────────

test('sop returns the module sop row', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $sop = GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);

    expect($module->sop()?->id)->toBe($sop->id);
});

test('sop returns null when the module has no sop', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Table, 'slug' => 'ift']);

    expect($module->sop())->toBeNull();
});

// ── Module::isSubscriber ──────────────────────────────────────────────────────

test('isSubscriber returns true when user has a subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    expect($module->isSubscriber($user))->toBeTrue();
});

test('isSubscriber returns false when user has no subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->isSubscriber($user))->toBeFalse();
});

// ── Module::isEditor ──────────────────────────────────────────────────────

test('isEditor returns true when user is an editor', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    expect($module->isEditor($user))->toBeTrue();
});

test('isEditor returns false when user is not an editor', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->isEditor($user))->toBeFalse();
});

// ── Module::latestReleasedVersion ────────────────────────────────────────────

test('latestReleasedVersion returns the most recently released version', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->for($module)->create([
        'version_string' => '0.9.0',
        'released_at' => now()->subDay(),
    ]);
    $latest = ModuleVersion::factory()->for($module)->create([
        'version_string' => '1.1.0',
        'released_at' => now(),
    ]);
    ModuleVersion::factory()->for($module)->create([
        'version_string' => '2.0.0',
        'released_at' => null,
    ]);

    expect($module->latestReleasedVersion()?->id)->toBe($latest->id)
        ->and($module->relationLoaded('versions'))->toBeFalse()
        ->and($module->relationLoaded('releasedVersions'))->toBeFalse();
});

test('latestReleasedVersion breaks equal released_at ties by created_at then id', function (): void {
    $module = Module::factory()->create();
    $releasedAt = '2026-01-01 12:00:00';
    $createdEarlier = ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 10:00:00',
    ]);
    $createdLater = ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '2.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);

    expect($module->latestReleasedVersion()?->id)->toBe($createdLater->id);

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($createdLater->id)
        ->and($createdEarlier->id)->not->toBe($createdLater->id);
});

test('latestReleasedVersion breaks equal released_at and created_at ties by id', function (): void {
    $module = Module::factory()->create();
    $releasedAt = '2026-01-01 12:00:00';
    ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => $releasedAt,
    ]);
    $higherId = ModuleVersion::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'version_string' => '2.0.0',
        'released_at' => $releasedAt,
        'created_at' => $releasedAt,
    ]);

    expect($module->latestReleasedVersion()?->id)->toBe($higherId->id);

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($higherId->id);
});

test('latestReleasedVersion reads the eager-loaded relation when present', function (): void {
    $module = Module::factory()->create();
    $released = ModuleVersion::factory()->for($module)->released()->create();

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($released->id);
});

test('latestReleasedVersion reads eager-loaded released versions when present', function (): void {
    $module = Module::factory()->create();
    $earlier = ModuleVersion::factory()->for($module)->released()->create(['released_at' => now()->subDay()]);
    $latest = ModuleVersion::factory()->for($module)->released()->create(['released_at' => now()]);
    ModuleVersion::factory()->for($module)->create(['released_at' => null]);

    $module->load('releasedVersions');

    expect($module->latestReleasedVersion()?->id)->toBe($latest->id)
        ->and($earlier->id)->not->toBe($latest->id)
        ->and($module->releasedVersions)->toHaveCount(2);
});

test('latestReleasedVersion returns null when nothing is released', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->for($module)->create(['released_at' => null]);

    expect($module->latestReleasedVersion())->toBeNull();
});

// ── ModuleConfig::coverImage ─────────────────────────────────────────────────

test('coverImage returns the configured url', function (): void {
    $module = Module::factory()->create([
        'config' => ['cover_image' => 'https://example.com/cover.png'],
    ]);

    expect($module->config->coverImage())->toBe('https://example.com/cover.png');
});

test('coverImage ignores non-string values', function (): void {
    $module = Module::factory()->create([
        'config' => ['cover_image' => ['not-a-url']],
    ]);

    expect($module->config->coverImage())->toBeNull();
});
