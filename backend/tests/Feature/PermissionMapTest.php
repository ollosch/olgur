<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionMap;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

/**
 * @return array<string, bool>
 */
function modulePermissions(System $system, Module $module): array
{
    return getJson('/api/systems/'.$system->id.'/modules')
        ->json('data.0.permissions');
}

/**
 * @return array<string, array<string, bool>>
 */
function modulePermissionsById(System $system): array
{
    $response = getJson('/api/systems/'.$system->id.'/modules')->json('data');
    $permissions = [];

    foreach ($response as $row) {
        $permissions[$row['id']] = $row['permissions'];
    }

    return $permissions;
}

/**
 * @return array{user: User, system: System, core: Module, subscribed: Module, unsubscribed: Module}
 */
function permissionMapScenario(string $role): array
{
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $subscribed = Module::factory()->for($system)->create(['slug' => 'subscribed']);
    $unsubscribed = Module::factory()->for($system)->create(['slug' => 'unsubscribed']);
    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $subscribed->id])->released()->create();

    $user = $role === 'super admin' ? User::factory()->superAdmin()->create() : User::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'admin' => $role === 'system admin',
        'proofreader' => $role === 'proofreader',
    ]);

    if ($role !== 'super admin') {
        match ($role) {
            'system admin', 'member' => null,
            'subscriber' => Subscription::factory()->for($user)->for($subscribed)->create(['editor' => false]),
            'module editor' => [
                Subscription::factory()->for($user)->for($core)->create(['editor' => false]),
                Subscription::factory()->for($user)->for($subscribed)->editor()->create(),
            ],
            'proofreader' => Subscription::factory()->for($user)->for($subscribed)->create(['editor' => false]),
            default => throw new InvalidArgumentException('Unknown permission-map role: '.$role),
        };
    }

    return [
        'user' => $user,
        'system' => $system,
        'core' => $core,
        'subscribed' => $subscribed,
        'unsubscribed' => $unsubscribed,
    ];
}

// ── Module-level permission maps ──────────────────────────────────────────────

test('a super admin receives every module permission', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    actingAs(User::factory()->superAdmin()->create());

    $permissions = modulePermissions($system, $module);

    expect($permissions)->toBe([
        'module.update' => true,
        'module.delete' => true,
        'content.view_draft' => true,
        'content.view_released' => true,
        'content.edit' => true,
        'content.proofread' => true,
        'version.publish' => true,
        'version.amend_latest' => true,
        'subscription.manage' => true,
    ]);
});

test('a system admin sees management permissions for a module', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    actingAs($admin);

    $permissions = modulePermissions($system, $module);

    expect($permissions['module.update'])->toBeTrue()
        ->and($permissions['module.delete'])->toBeTrue()
        ->and($permissions['content.view_draft'])->toBeTrue()
        ->and($permissions['content.view_released'])->toBeTrue()
        ->and($permissions['content.edit'])->toBeTrue()
        ->and($permissions['content.proofread'])->toBeTrue()
        ->and($permissions['version.publish'])->toBeTrue()
        ->and($permissions['version.amend_latest'])->toBeTrue()
        ->and($permissions['subscription.manage'])->toBeTrue();
});

test('a module editor loads draft content and can publish but cannot manage subscriptions', function (): void {
    $system = System::factory()->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($editor)->for($module)->editor()->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    actingAs($editor);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.view_draft'])->toBeTrue()
        ->and($permissions['content.edit'])->toBeTrue()
        ->and($permissions['content.proofread'])->toBeTrue()
        ->and($permissions['module.update'])->toBeTrue()
        ->and($permissions['version.publish'])->toBeTrue()
        ->and($permissions['version.amend_latest'])->toBeTrue()
        ->and($permissions['module.delete'])->toBeFalse()
        ->and($permissions['subscription.manage'])->toBeFalse()
        ->and($permissions['content.view_released'])->toBeTrue();
});

test('an editor reads draft content for every subscribed module but only edits assigned modules', function (): void {
    $system = System::factory()->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();

    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $assigned = Module::factory()->for($system)->create(['slug' => 'assigned']);
    $subscribed = Module::factory()->for($system)->create(['slug' => 'subscribed']);
    $unsubscribed = Module::factory()->for($system)->create(['slug' => 'unsubscribed']);

    Subscription::factory()->for($editor)->for($core)->create(['editor' => false]);
    Subscription::factory()->for($editor)->for($assigned)->editor()->create();
    Subscription::factory()->for($editor)->for($subscribed)->create(['editor' => false]);

    ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
    ModuleVersion::factory()->state(['module_id' => $subscribed->id])->released()->create();

    actingAs($editor);

    $permissions = modulePermissionsById($system);

    expect($permissions[$core->id]['content.view_draft'])->toBeTrue()
        ->and($permissions[$core->id]['content.edit'])->toBeFalse()
        ->and($permissions[$core->id]['content.proofread'])->toBeTrue()
        ->and($permissions[$core->id]['module.update'])->toBeFalse()
        ->and($permissions[$core->id]['version.publish'])->toBeFalse()
        ->and($permissions[$core->id]['version.amend_latest'])->toBeFalse()
        ->and($permissions[$subscribed->id]['content.view_draft'])->toBeTrue()
        ->and($permissions[$subscribed->id]['content.edit'])->toBeFalse()
        ->and($permissions[$subscribed->id]['content.proofread'])->toBeTrue()
        ->and($permissions[$subscribed->id]['module.update'])->toBeFalse()
        ->and($permissions[$subscribed->id]['version.publish'])->toBeFalse()
        ->and($permissions[$subscribed->id]['version.amend_latest'])->toBeFalse()
        ->and($permissions[$assigned->id]['content.view_draft'])->toBeTrue()
        ->and($permissions[$assigned->id]['content.edit'])->toBeTrue()
        ->and($permissions[$assigned->id]['content.proofread'])->toBeTrue()
        ->and($permissions[$assigned->id]['module.update'])->toBeTrue()
        ->and($permissions[$assigned->id]['version.publish'])->toBeTrue()
        ->and($permissions[$assigned->id]['version.amend_latest'])->toBeTrue()
        ->and($permissions[$assigned->id]['module.delete'])->toBeFalse()
        ->and($permissions[$assigned->id]['subscription.manage'])->toBeFalse()
        ->and($permissions[$unsubscribed->id]['content.view_draft'])->toBeFalse()
        ->and($permissions[$unsubscribed->id]['content.edit'])->toBeFalse()
        ->and($permissions[$unsubscribed->id]['content.proofread'])->toBeFalse();
});

test('an editor role in another system does not grant draft reading here', function (): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($user)->for($otherSystem)->create();

    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    Subscription::factory()->for($user)->for($module)->create(['editor' => false]);
    Subscription::factory()->for($user)->for($otherModule)->editor()->create();

    actingAs($user);

    $permissions = modulePermissionsById($system);

    expect($permissions[$module->id]['content.view_draft'])->toBeFalse()
        ->and($permissions[$module->id]['content.edit'])->toBeFalse()
        ->and($permissions[$module->id]['version.publish'])->toBeFalse();
});

test('a proofreader can proofread content but cannot manage it', function (): void {
    $system = System::factory()->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($proofreader)->for($module)->create(['editor' => false]);
    actingAs($proofreader);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.proofread'])->toBeTrue()
        ->and($permissions['content.view_draft'])->toBeFalse()
        ->and($permissions['content.edit'])->toBeFalse();
});

test('a proofreader without a subscription receives no proofread permission', function (): void {
    $system = System::factory()->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    $module = Module::factory()->for($system)->create();
    actingAs($proofreader);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.proofread'])->toBeFalse();
});

test('a plain subscriber reads released content but cannot view or edit draft content', function (): void {
    $system = System::factory()->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create(['editor' => false]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    actingAs($subscriber);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.view_draft'])->toBeFalse()
        ->and($permissions['content.view_released'])->toBeTrue()
        ->and($permissions['content.edit'])->toBeFalse()
        ->and($permissions['content.proofread'])->toBeFalse()
        ->and($permissions['module.update'])->toBeFalse()
        ->and($permissions['version.publish'])->toBeFalse()
        ->and($permissions['module.delete'])->toBeFalse()
        ->and($permissions['subscription.manage'])->toBeFalse();
});

test('a subscriber cannot read released content from a module without a snapshot', function (): void {
    $system = System::factory()->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create(['editor' => false]);
    actingAs($subscriber);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.view_draft'])->toBeFalse()
        ->and($permissions['content.view_released'])->toBeFalse();
});

test('a member without a subscription receives no content permissions', function (): void {
    $system = System::factory()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    actingAs($member);

    $permissions = modulePermissions($system, $module);

    expect($permissions['content.view_draft'])->toBeFalse()
        ->and($permissions['content.view_released'])->toBeFalse()
        ->and($permissions['content.edit'])->toBeFalse()
        ->and($permissions['content.proofread'])->toBeFalse();
});

// ── System-level permission maps ──────────────────────────────────────────────

test('a system payload exposes admin permissions for a system admin', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    $permissions = getJson('/api/systems/'.$system->id)->json('data.permissions');

    expect($permissions)->toBe([
        'system.manage' => true,
        'membership.manage' => true,
        'module.create' => true,
    ]);
});

test('a system payload exposes no admin permissions for a regular member', function (): void {
    $system = System::factory()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();
    actingAs($member);

    $permissions = getJson('/api/systems/'.$system->id)->json('data.permissions');

    expect($permissions)->toBe([
        'system.manage' => false,
        'membership.manage' => false,
        'module.create' => false,
    ]);
});

test('a super admin receives every system permission', function (): void {
    $system = System::factory()->create();
    actingAs(User::factory()->superAdmin()->create());

    $permissions = getJson('/api/systems/'.$system->id)->json('data.permissions');

    expect($permissions)->toBe([
        'system.manage' => true,
        'membership.manage' => true,
        'module.create' => true,
    ]);
});

// ── Batched permission maps ──────────────────────────────────────────────────

test('batched permission maps match single-item maps for every role', function (string $role): void {
    $scenario = permissionMapScenario($role);
    $user = $scenario['user'];
    $system = $scenario['system'];
    $modules = collect([$scenario['core'], $scenario['subscribed'], $scenario['unsubscribed']]);
    actingAs($user);

    $permissionMap = resolve(PermissionMap::class);

    $batchedModules = $permissionMap->moduleMaps($user, $system, $modules);
    $listed = modulePermissionsById($system);

    foreach ($modules as $module) {
        expect($batchedModules[$module->id])->toBe($permissionMap->module($user, $system, $module))
            ->and($listed[$module->id])->toBe($batchedModules[$module->id]);
    }

    $batchedSystems = $permissionMap->systemMaps($user, collect([$system]));

    expect($batchedSystems[$system->id])->toBe($permissionMap->system($user, $system))
        ->and(getJson('/api/systems')->json('data.0.permissions'))->toBe($batchedSystems[$system->id]);
})->with([
    'system admin',
    'module editor',
    'subscriber',
    'member',
    'proofreader',
    'super admin',
]);

test('batched system permission maps use a constant number of queries as systems grow', function (): void {
    $user = User::factory()->create();
    $first = System::factory()->create();
    Membership::factory()->for($user)->for($first)->create();
    $permissionMap = resolve(PermissionMap::class);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    $permissionMap->systemMaps($user, collect([$first]));
    $smallCount = count($queries);

    $systems = collect([$first]);
    foreach (range(1, 4) as $index) {
        $system = System::factory()->create(['slug' => 'extra-system-'.$index]);
        Membership::factory()->for($user)->for($system)->create();
        $systems->push($system);
    }

    $queries = [];
    $permissionMap->systemMaps($user, $systems);
    $largeCount = count($queries);

    expect($largeCount)->toBe($smallCount);
});

test('batched module permission maps query distinct released module ids', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $released = Module::factory()->for($system)->create(['slug' => 'released']);
    $unreleased = Module::factory()->for($system)->create(['slug' => 'unreleased']);
    Subscription::factory()->for($user)->for($released)->create(['editor' => false]);
    Subscription::factory()->for($user)->for($unreleased)->create(['editor' => false]);
    ModuleVersion::factory()->count(3)->state(['module_id' => $released->id])->released()->create();
    ModuleVersion::factory()->count(2)->state(['module_id' => $unreleased->id])->create(['released_at' => null]);
    $permissionMap = resolve(PermissionMap::class);

    $versionQueries = [];
    DB::listen(function (QueryExecuted $query) use (&$versionQueries): void {
        if (str_contains($query->sql, 'module_versions')) {
            $versionQueries[] = $query->sql;
        }
    });

    $maps = $permissionMap->moduleMaps($user, $system, collect([$released, $unreleased]));

    expect($versionQueries)->toHaveCount(1)
        ->and(mb_strtolower($versionQueries[0]))
        ->toContain('distinct')
        ->toContain('module_id')
        ->and($maps[$released->id]['content.view_released'])->toBeTrue()
        ->and($maps[$unreleased->id]['content.view_released'])->toBeFalse();
});

test('batched module permission maps use a constant number of queries as modules grow', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $first = Module::factory()->for($system)->create(['slug' => 'first']);
    Subscription::factory()->for($user)->for($first)->create(['editor' => false]);
    ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create();
    $permissionMap = resolve(PermissionMap::class);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    $permissionMap->moduleMaps($user, $system, collect([$first]));
    $smallCount = count($queries);

    $modules = collect([$first]);
    foreach (range(1, 4) as $index) {
        $module = Module::factory()->for($system)->create(['slug' => 'extra-module-'.$index]);
        Subscription::factory()->for($user)->for($module)->create(['editor' => false]);
        ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
        $modules->push($module);
    }

    $queries = [];
    $permissionMap->moduleMaps($user, $system, $modules);
    $largeCount = count($queries);

    expect($largeCount)->toBe($smallCount);
});
