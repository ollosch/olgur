<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

final readonly class GameImportUserProvisioner
{
    public function provision(
        ?string $userEmail,
        string $systemSlug,
        ImportReporter $reporter,
    ): ?User {
        if ($userEmail === null || $userEmail === '') {
            return null;
        }

        $user = User::query()->where('email', $userEmail)->first();

        if ($user === null) {
            $reporter->warn(sprintf('No user found with email "%s", skipping admin assignment.', $userEmail));

            return null;
        }

        $system = System::query()->where('slug', $systemSlug)->firstOrFail();

        /** @var Membership $membership */
        $membership = Membership::query()->firstOrCreate(
            ['user_id' => $user->id, 'system_id' => $system->id],
            ['admin' => true, 'config' => []],
        );

        if (! $membership->wasRecentlyCreated) {
            $membership->admin = true;
            $membership->save();
        }

        $reporter->info(sprintf('User "%s" is now admin of system "%s".', $userEmail, $systemSlug));

        // Subscribe the user to every module in the system (editor access)
        // so the frontend shows them as subscribed, matching the behaviour
        // of SystemController::store() which subscribes the creator to the
        // auto-created core module.
        $system->modules()->each(function (Module $module) use ($user): void {
            Subscription::query()->firstOrCreate(
                ['user_id' => $user->id, 'module_id' => $module->id],
                ['editor' => true],
            );
        });

        $reporter->info(sprintf('User "%s" subscribed to all modules of system "%s".', $userEmail, $systemSlug));

        return $user;
    }
}
