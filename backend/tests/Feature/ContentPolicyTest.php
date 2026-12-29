<?php

declare(strict_types=1);

use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Policies\ContentPolicy;
use App\Policies\ModulePolicy;
use Illuminate\Support\Facades\Gate;

dataset('content models', [
    'rules' => [Rule::class],
    'index entries' => [IndexEntry::class],
    'game data' => [GameDatum::class],
    'draft changes' => [ModuleDraftChange::class],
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

test('content policy grants draft reads, content mutations, and draft-change review by role', function (string $role, bool $viewDraft, bool $edit): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentPolicyUser($role, $system, $module, $otherModule);

    $policy = resolve(ContentPolicy::class);

    expect($policy->viewAny($user, $system, $module))->toBe($viewDraft)
        ->and($policy->view($user, $system, $module))->toBe($viewDraft)
        ->and($policy->create($user, $system, $module))->toBe($edit)
        ->and($policy->update($user, $system, $module))->toBe($edit)
        ->and($policy->delete($user, $system, $module))->toBe($edit)
        ->and($policy->viewDraftChanges($user, $system, $module))->toBe($edit);
})->with('content policy roles');

test('module policy viewDraft delegates the shared draft read decision', function (string $role, bool $viewDraft): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentPolicyUser($role, $system, $module, $otherModule);

    expect(resolve(ModulePolicy::class)->viewDraft($user, $module))->toBe($viewDraft);
})->with('content policy roles');

test('content models are mapped to the content policy through the gate', function (string $modelClass): void {
    expect(Gate::getPolicyFor($modelClass))->toBeInstanceOf(ContentPolicy::class);
})->with('content models');

test('the gate authorizes content abilities for every content model', function (string $modelClass): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $editor = contentPolicyUser('module editor', $system, $module, $otherModule);
    $subscriber = contentPolicyUser('subscriber', $system, $module, $otherModule);

    foreach (['viewAny', 'view', 'create', 'update', 'delete'] as $ability) {
        expect(Gate::forUser($editor)->allows($ability, [$modelClass, $system, $module]))->toBeTrue()
            ->and(Gate::forUser($subscriber)->allows($ability, [$modelClass, $system, $module]))->toBeFalse();
    }

    if ($modelClass === ModuleDraftChange::class) {
        expect(Gate::forUser($editor)->allows('viewDraftChanges', [$modelClass, $system, $module]))->toBeTrue()
            ->and(Gate::forUser($subscriber)->allows('viewDraftChanges', [$modelClass, $system, $module]))->toBeFalse();
    }
})->with('content models');

test('content policy does not implement the global super_admin bypass itself', function (): void {
    $superAdmin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $policy = resolve(ContentPolicy::class);

    expect($policy->viewAny($superAdmin, $system, $module))->toBeFalse()
        ->and($policy->create($superAdmin, $system, $module))->toBeFalse()
        ->and($policy->viewDraftChanges($superAdmin, $system, $module))->toBeFalse();
});
