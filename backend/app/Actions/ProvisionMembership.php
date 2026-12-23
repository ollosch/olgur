<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

final readonly class ProvisionMembership
{
    /**
     * Ensure a user is a member of the system and subscribe them to the given
     * modules. When system-admin status is requested an existing membership is
     * promoted.
     *
     * @param  list<Module>  $modules
     */
    public function execute(
        User $user,
        System $system,
        bool $admin = false,
        array $modules = [],
        bool $editor = false,
    ): Membership {
        /** @var Membership $membership */
        $membership = Membership::query()->firstOrCreate(
            ['user_id' => $user->id, 'system_id' => $system->id],
            ['admin' => $admin, 'config' => []],
        );

        if ($admin && ! $membership->admin) {
            $membership->admin = true;
            $membership->save();
        }

        foreach ($modules as $module) {
            Subscription::query()->firstOrCreate([
                'user_id' => $user->id,
                'module_id' => $module->id,
            ], [
                'editor' => $editor,
            ]);
        }

        return $membership;
    }

    /**
     * Ensure a user is a member of the system and subscribe them to every
     * module in the system, including the core module.
     */
    public function executeForAllModules(
        User $user,
        System $system,
        bool $admin = false,
        bool $editor = false,
    ): Membership {
        $coreModule = $system->coreModule();

        /** @var list<Module> $modules */
        $modules = $coreModule instanceof Module ? [$coreModule] : [];

        foreach ($system->modules()->where('is_core', false)->get() as $module) {
            $modules[] = $module;
        }

        return $this->execute($user, $system, $admin, $modules, $editor);
    }
}
