<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;

final readonly class IndexEntryPolicy
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * Readers with Draft access can list index entries.
     */
    public function viewAny(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Readers with Draft access can view an index entry.
     */
    public function view(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Module editors and system admins can create index entries in a module.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can update an index entry.
     */
    public function update(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can delete an index entry.
     */
    public function delete(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }
}
