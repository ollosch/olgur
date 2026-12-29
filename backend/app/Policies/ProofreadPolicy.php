<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;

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
     * Proofreading is review-only; viewing the status map requires proofread role.
     */
    public function view(User $user, System $system): bool
    {
        return $this->viewAny($user, $system);
    }

    /**
     * System admins, explicit proofreaders, and module editors can proofread a
     * module they can view.
     */
    public function canProofreadModule(User $user, System $system, Module $module): bool
    {
        if (! $this->hasProofreadRole($user, $system)) {
            return false;
        }

        return $this->canViewModule($user, $system, $module);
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

    private function hasProofreadRole(User $user, System $system): bool
    {
        if ($system->isAdmin($user) || $system->isProofreader($user)) {
            return true;
        }

        return $system->hasEditorSubscription($user);
    }

    private function canViewModule(User $user, System $system, Module $module): bool
    {
        if ($module->isSubscriber($user)) {
            return true;
        }

        return $system->isAdmin($user);
    }
}
