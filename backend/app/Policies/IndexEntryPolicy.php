<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;

final readonly class IndexEntryPolicy
{
    public function __construct(private ModulePolicy $modulePolicy) {}

    /**
     * Readers with Draft access can list index entries.
     */
    public function viewAny(User $user, System $system, Module $module): bool
    {
        return $this->modulePolicy->viewDraft($user, $module);
    }

    /**
     * Readers with Draft access can view an index entry.
     */
    public function view(User $user, System $system, Module $module): bool
    {
        return $this->modulePolicy->viewDraft($user, $module);
    }

    /**
     * Module editors and system admins can create index entries in a module.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        if ($module->isEditor($user)) {
            return true;
        }

        return $system->isAdmin($user);
    }

    /**
     * Module editors and system admins can update an index entry.
     */
    public function update(User $user, System $system, Module $module): bool
    {
        if ($module->isEditor($user)) {
            return true;
        }

        return $system->isAdmin($user);
    }

    /**
     * Module editors and system admins can delete an index entry.
     */
    public function delete(User $user, System $system, Module $module): bool
    {
        if ($module->isEditor($user)) {
            return true;
        }

        return $system->isAdmin($user);
    }
}
