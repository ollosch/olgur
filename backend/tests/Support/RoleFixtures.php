<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

final class RoleFixtures
{
    /**
     * Create an actor for the canonical content authorization role matrix.
     */
    public static function contentUser(string $role, System $system, Module $module, Module $otherModule): User
    {
        if ($role === 'super admin') {
            return User::factory()->superAdmin()->create();
        }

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
            'module editor' => [
                Subscription::factory()->for($user)->for($module)->editor()->create(),
                Subscription::factory()->for($user)->for($otherModule)->create(['editor' => false]),
            ],
            default => throw new InvalidArgumentException('Unknown content authorization role: '.$role),
        };

        return $user;
    }

    /**
     * @return array{user: User, system: System, core: Module, subscribed: Module, unsubscribed: Module}
     */
    public static function permissionMapScenario(string $role): array
    {
        $system = System::factory()->create();
        $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
        $subscribed = Module::factory()->for($system)->create(['slug' => 'subscribed']);
        $unsubscribed = Module::factory()->for($system)->create(['slug' => 'unsubscribed']);
        ModuleVersion::factory()->state(['module_id' => $core->id])->released()->create();
        ModuleVersion::factory()->state(['module_id' => $subscribed->id])->released()->create();

        $user = self::contentUser($role, $system, $subscribed, $core);

        if ($role === 'super admin') {
            Membership::factory()->for($user)->for($system)->create();
        }

        return [
            'user' => $user,
            'system' => $system,
            'core' => $core,
            'subscribed' => $subscribed,
            'unsubscribed' => $unsubscribed,
        ];
    }

    public static function policyUser(System $system, bool $admin = false, bool $proofreader = false, ?Module $module = null): User
    {
        $user = User::factory()->create();
        Membership::factory()->for($user)->for($system)->create([
            'admin' => $admin,
            'proofreader' => $proofreader,
        ]);

        if ($module instanceof Module) {
            Subscription::factory()->for($user)->for($module)->create();
        }

        return $user;
    }
}
