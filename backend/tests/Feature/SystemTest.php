<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

test('system slug is unique', function (): void {
    System::factory()->create(['slug' => 'asl']);

    expect(fn () => System::factory()->create(['slug' => 'asl']))
        ->toThrow(QueryException::class);
});

// ── System::isMember ──────────────────────────────────────────────────────

test('isMember returns true when user has a membership', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();

    expect($system->isMember($user))->toBeTrue();
});

test('isMember returns false when user has no membership', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();

    expect($system->isMember($user))->toBeFalse();
});

// ── System::isAdmin ──────────────────────────────────────────────────────

test('isAdmin returns true when user is an admin', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    expect($system->isAdmin($user))->toBeTrue();
});

test('isAdmin returns false when user is not an admin', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();

    expect($system->isAdmin($user))->toBeFalse();
});

// ── System::isProofreader ─────────────────────────────────────────────────

test('isProofreader returns true when user is a proofreader', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->proofreader()->create();

    expect($system->isProofreader($user))->toBeTrue();
});

test('isProofreader returns false when user is not a proofreader', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();

    expect($system->isProofreader($user))->toBeFalse();
});

// ── System::coreModule ─────────────────────────────────────────────────────

test('coreModule returns the core module', function (): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    Module::factory()->for($system)->create();

    expect($system->coreModule()?->id)->toBe($core->id);
});

test('coreModule returns null when there is no core module', function (): void {
    $system = System::factory()->create();

    expect($system->coreModule())->toBeNull();
});

test('publiclyAvailable scope returns only systems whose core is released', function (): void {
    $released = System::factory()->create();
    $releasedCore = Module::factory()->for($released)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $releasedCore->id])->released()->create();

    $unreleased = System::factory()->create();
    $unreleasedCore = Module::factory()->for($unreleased)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $unreleasedCore->id])->create();

    $expansionOnly = System::factory()->create();
    Module::factory()->for($expansionOnly)->core()->create();
    $expansion = Module::factory()->for($expansionOnly)->create();
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->released()->create();

    $ids = System::query()->publiclyAvailable()->pluck('id');

    expect($ids)->toHaveCount(1)
        ->and($ids->first())->toBe($released->id);
});

test('isPubliclyAvailable returns true only when the core module has a released version', function (): void {
    $released = System::factory()->create();
    $releasedCore = Module::factory()->for($released)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $releasedCore->id])->released()->create();

    $unreleased = System::factory()->create();
    $unreleasedCore = Module::factory()->for($unreleased)->core()->create();
    ModuleVersion::factory()->state(['module_id' => $unreleasedCore->id])->create();

    $expansionOnly = System::factory()->create();
    Module::factory()->for($expansionOnly)->core()->create();
    $expansion = Module::factory()->for($expansionOnly)->create();
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->released()->create();

    $noCore = System::factory()->create();

    expect($released->isPubliclyAvailable())->toBeTrue()
        ->and($unreleased->isPubliclyAvailable())->toBeFalse()
        ->and($expansionOnly->isPubliclyAvailable())->toBeFalse()
        ->and($noCore->isPubliclyAvailable())->toBeFalse();
});
