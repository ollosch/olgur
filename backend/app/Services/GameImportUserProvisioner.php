<?php

declare(strict_types=1);

namespace App\Services;

use App\Actions\ProvisionSystemAccess;
use App\Models\System;
use App\Models\User;

final readonly class GameImportUserProvisioner
{
    public function __construct(
        private ProvisionSystemAccess $provisionSystemAccess,
    ) {}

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

        $this->provisionSystemAccess->executeForAllModules(
            $user,
            $system,
            admin: true,
            editor: true,
        );

        $reporter->info(sprintf('User "%s" is now admin of system "%s".', $userEmail, $systemSlug));
        $reporter->info(sprintf('User "%s" subscribed to all modules of system "%s".', $userEmail, $systemSlug));

        return $user;
    }
}
