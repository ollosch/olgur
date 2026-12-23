<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

final readonly class ProvisionSystemAccess
{
    public function __construct(
        private SubscribeToModule $subscribeToModule,
    ) {}

    /**
     * Ensure a user is a member of the system and subscribe them to the given
     * module, or to the core module when none is given. When system-admin
     * status is requested an existing membership is promoted.
     */
    public function execute(
        User $user,
        System $system,
        bool $admin = false,
        ?Module $module = null,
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

        $targetModule = $module ?? $system->coreModule();

        if ($targetModule instanceof Module) {
            $this->subscribeToModule->execute($user, $targetModule, $editor);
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
        $membership = $this->execute($user, $system, $admin, $system->coreModule(), $editor);

        $system->modules()
            ->where('is_core', false)
            ->get()
            ->each(fn (Module $module): Subscription => $this->subscribeToModule->execute($user, $module, $editor));

        return $membership;
    }
}
