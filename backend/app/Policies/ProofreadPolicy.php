<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionInputs;

final class ProofreadPolicy
{
    /**
     * System admins, explicit proofreaders, and system editors can list a
     * system's proofreads.
     */
    public function viewAny(User $user, System $system): bool
    {
        return $this->hasProofreadRole($user, $system);
    }

    /**
     * System admins, explicit proofreaders, and module editors can proofread a
     * module they can view.
     */
    public function canProofreadModule(User $user, System $system, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if (! $this->hasProofreadRole($user, $system, $inputs)) {
            return false;
        }

        return $this->canViewModule($user, $system, $module, $inputs);
    }

    /**
     * System admins, explicit proofreaders, and module editors can add a
     * proofread, provided they can view the target entity's module.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        return $this->canProofreadModule($user, $system, $module);
    }

    /**
     * Users may only remove their own proofread rows.
     */
    public function delete(User $user, Proofread $proofread, System $system, Module $module): bool
    {
        if ($proofread->user_id !== $user->id) {
            return false;
        }

        return $this->canProofreadModule($user, $system, $module);
    }

    private function hasProofreadRole(User $user, System $system, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isAdmin($system->id) ?? $system->isAdmin($user)) {
            return true;
        }

        if ($inputs?->isProofreader($system->id) ?? $system->isProofreader($user)) {
            return true;
        }

        return $inputs?->hasEditorSubscription($system->id) ?? $system->hasEditorSubscription($user);
    }

    private function canViewModule(User $user, System $system, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isSubscriber($module->id) ?? $module->isSubscriber($user)) {
            return true;
        }

        return $inputs?->isAdmin($system->id) ?? $system->isAdmin($user);
    }
}
