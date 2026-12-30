<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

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

test('different systems may each have one core module', function (): void {
    $first = System::factory()->create();
    $second = System::factory()->create();
    $firstCore = Module::factory()->for($first)->core()->create();
    $secondCore = Module::factory()->for($second)->core()->create();

    expect($first->coreModule()?->id)->toBe($firstCore->id)
        ->and($second->coreModule()?->id)->toBe($secondCore->id);
});

test('deleting a system cascades to its modules', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $system->delete();

    expect(Module::query()->find($module->id))->toBeNull();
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
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '0.9.0',
        'released_at' => now()->subDay(),
    ]);
    $latest = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '1.1.0',
        'released_at' => now(),
    ]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '2.0.0',
        'released_at' => null,
    ]);

    expect($module->latestReleasedVersion()?->id)->toBe($latest->id)
        ->and($module->relationLoaded('versions'))->toBeFalse();
});

test('latestReleasedVersion breaks equal released_at ties by created_at then id', function (): void {
    $module = Module::factory()->create();
    $releasedAt = '2026-01-01 12:00:00';
    $createdEarlier = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 10:00:00',
    ]);
    $createdLater = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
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
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => $releasedAt,
    ]);
    $higherId = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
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
    $released = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($released->id);
});

test('latestReleasedVersion returns null when nothing is released', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);

    expect($module->latestReleasedVersion())->toBeNull();
});

test('latestReleasedVersion comparator treats identical versions equally', function (): void {
    $version = ModuleVersion::factory()->state(['module_id' => Module::factory()])->released()->create();

    expect(ModuleVersion::compareLatestRelease($version, $version))->toBe(0);
});
