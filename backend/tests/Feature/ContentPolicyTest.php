<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Policies\GameDatumPolicy;
use App\Policies\IndexEntryPolicy;
use App\Policies\ModuleDraftChangePolicy;
use App\Policies\ModulePolicy;
use App\Policies\RulePolicy;

dataset('content policies', [
    'rules' => [RulePolicy::class],
    'index entries' => [IndexEntryPolicy::class],
    'game data' => [GameDatumPolicy::class],
]);

dataset('content policy roles', [
    'member' => ['member', false, false],
    'subscriber' => ['subscriber', false, false],
    'proofreader' => ['proofreader', false, false],
    'editor elsewhere' => ['editor elsewhere', true, false],
    'module editor' => ['module editor', true, true],
    'system admin' => ['system admin', true, true],
]);

function contentPolicyUser(string $role, System $system, Module $module, Module $otherModule): User
{
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'admin' => $role === 'system admin',
        'proofreader' => $role === 'proofreader',
    ]);

    match ($role) {
        'member', 'system admin' => null,
        'subscriber', 'proofreader' => Subscription::factory()->for($user)->for($module)->create(['editor' => false]),
        'editor elsewhere' => [
            Subscription::factory()->for($user)->for($module)->create(['editor' => false]),
            Subscription::factory()->for($user)->for($otherModule)->editor()->create(),
        ],
        'module editor' => Subscription::factory()->for($user)->for($module)->editor()->create(),
        default => throw new InvalidArgumentException('Unknown content policy role: '.$role),
    };

    return $user;
}

test('content policies grant draft reads and mutations by role', function (string $policyClass, string $role, bool $viewDraft, bool $edit): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentPolicyUser($role, $system, $module, $otherModule);

    $policy = resolve($policyClass);

    expect($policy->viewAny($user, $system, $module))->toBe($viewDraft)
        ->and($policy->view($user, $system, $module))->toBe($viewDraft)
        ->and($policy->create($user, $system, $module))->toBe($edit)
        ->and($policy->update($user, $system, $module))->toBe($edit)
        ->and($policy->delete($user, $system, $module))->toBe($edit);
})->with('content policies')->with('content policy roles');

test('module policy viewDraft delegates the shared draft read decision', function (string $role, bool $viewDraft): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentPolicyUser($role, $system, $module, $otherModule);

    expect(resolve(ModulePolicy::class)->viewDraft($user, $module))->toBe($viewDraft);
})->with('content policy roles');

test('draft change policy grants view and reclassify rights only to module editors and system admins', function (string $role, bool $viewDraft, bool $edit): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentPolicyUser($role, $system, $module, $otherModule);

    $policy = resolve(ModuleDraftChangePolicy::class);

    expect($policy->viewAny($user, $system, $module))->toBe($edit)
        ->and($policy->update($user, $system, $module))->toBe($edit);
})->with('content policy roles');

test('content policies do not implement the global super_admin bypass themselves', function (string $policyClass): void {
    $superAdmin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $policy = resolve($policyClass);

    expect($policy->viewAny($superAdmin, $system, $module))->toBeFalse()
        ->and($policy->create($superAdmin, $system, $module))->toBeFalse();
})->with('content policies');
