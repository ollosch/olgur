<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\User;
use App\Services\PermissionInputs;

final class ModuleVersionPolicy
{
    /**
     * System admins and module subscribers can list a module's released versions.
     */
    public function viewAny(User $user, Module $module): bool
    {
        if ($module->system?->isAdmin($user)) {
            return true;
        }

        return $module->isSubscriber($user);
    }

    /**
     * Whether the module has released content the user may read: a released
     * snapshot must exist, and the user must be a system admin or subscriber.
     */
    public function canReadReleasedContent(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if (! ($inputs?->hasReleasedVersion($module->id) ?? $module->versions()->whereNotNull('released_at')->exists())) {
            return false;
        }

        if ($inputs?->isAdmin($module->system_id) ?? ($module->system?->isAdmin($user) === true)) {
            return true;
        }

        return $inputs?->isSubscriber($module->id) ?? $module->isSubscriber($user);
    }

    /**
     * Subscribers and system admins can read a released version's content.
     */
    public function viewReleased(User $user, Module $module, ModuleVersion $version): bool
    {
        if ($version->released_at === null) {
            return false;
        }

        return $this->canReadReleasedContent($user, $module);
    }

    /**
     * System admins and module editors can publish a new version.
     */
    public function create(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isAdmin($module->system_id) ?? ($module->system?->isAdmin($user) === true)) {
            return true;
        }

        return $inputs?->isEditor($module->id) ?? $module->isEditor($user);
    }

    /**
     * System admins and module editors can back-edit the latest released version.
     */
    public function amendLatest(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isAdmin($module->system_id) ?? ($module->system?->isAdmin($user) === true)) {
            return true;
        }

        return $inputs?->isEditor($module->id) ?? $module->isEditor($user);
    }
}
