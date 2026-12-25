<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\User;

/**
 * Reading and saving a tool state requires access to the module's released
 * content: a released module version must exist, and the user must be a system
 * admin or module subscriber. The global super_admin bypass lives in
 * Gate::before() and is intentionally not reimplemented here.
 */
final class ToolStatePolicy
{
    /**
     * Whether the user may read their saved state for the module.
     */
    public function view(User $user, Module $module): bool
    {
        return $this->canAccessModule($user, $module);
    }

    /**
     * Whether the user may save their state for the module.
     */
    public function update(User $user, Module $module): bool
    {
        return $this->canAccessModule($user, $module);
    }

    private function canAccessModule(User $user, Module $module): bool
    {
        if (! $module->versions()->whereNotNull('released_at')->exists()) {
            return false;
        }

        if ($module->system?->isAdmin($user) === true) {
            return true;
        }

        return $module->isSubscriber($user);
    }
}
