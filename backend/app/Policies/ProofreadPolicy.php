<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionInputs;

final class ProofreadPolicy
{
    /**
     * System admins, Proofreaders, and Module editors can list a
     * system's proofreads.
     */
    public function viewAny(User $user, System $system): bool
    {
        return $this->hasProofreadRole($user, $system);
    }

    /**
     * System admins, editors of the target Module, and explicit proofreaders
     * can proofread a Module they can view once it has a Released snapshot.
     */
    public function canProofreadModule(User $user, System $system, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if (! $this->isMember($user, $system, $inputs)) {
            return false;
        }

        if (! $this->hasReleasedSnapshot($module, $inputs)) {
            return false;
        }

        if (! $this->canViewModule($user, $system, $module, $inputs)) {
            return false;
        }

        if ($this->isAdmin($user, $system, $inputs)) {
            return true;
        }

        if ($this->isEditor($user, $module, $inputs)) {
            return true;
        }

        return $this->isProofreader($user, $system, $inputs);
    }

    /**
     * System admins, Proofreaders, and Module editors can add a
     * proofread, provided they can view the target entity's Module.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        return $this->canProofreadModule($user, $system, $module);
    }

    /**
     * Only System admins may reset a Module's proofread marks.
     */
    public function reset(User $user, System $system): bool
    {
        return $this->isAdmin($user, $system, null);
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

    private function hasProofreadRole(User $user, System $system): bool
    {
        if (! $system->isMember($user)) {
            return false;
        }

        if ($system->isAdmin($user)) {
            return true;
        }

        if ($system->isProofreader($user)) {
            return true;
        }

        return $system->hasEditorSubscription($user);
    }

    private function isMember(User $user, System $system, ?PermissionInputs $inputs): bool
    {
        return $inputs?->isMember($system->id) ?? $system->isMember($user);
    }

    private function isAdmin(User $user, System $system, ?PermissionInputs $inputs): bool
    {
        return $inputs?->isAdmin($system->id) ?? $system->isAdmin($user);
    }

    private function isProofreader(User $user, System $system, ?PermissionInputs $inputs): bool
    {
        return $inputs?->isProofreader($system->id) ?? $system->isProofreader($user);
    }

    private function isEditor(User $user, Module $module, ?PermissionInputs $inputs): bool
    {
        return $inputs?->isEditor($module->id) ?? $module->isEditor($user);
    }

    private function canViewModule(User $user, System $system, Module $module, ?PermissionInputs $inputs): bool
    {
        if ($this->isAdmin($user, $system, $inputs)) {
            return true;
        }

        return $inputs?->isSubscriber($module->id) ?? $module->isSubscriber($user);
    }

    private function hasReleasedSnapshot(Module $module, ?PermissionInputs $inputs): bool
    {
        return $inputs?->hasReleasedVersion($module->id) ?? $module->latestReleasedVersion() instanceof ModuleVersion;
    }
}
