<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;
use App\Services\PermissionInputs;

final readonly class ModulePolicy
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * System members can list modules.
     */
    public function viewAny(User $user, System $system): bool
    {
        return $system->isMember($user);
    }

    /**
     * System members can view a module.
     */
    public function view(User $user, Module $module): bool
    {
        return (bool) $module->system?->isMember($user);
    }

    /**
     * Whether the user may read this module's Draft content.
     */
    public function viewDraft(User $user, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * System admins can create modules within their system.
     */
    public function create(User $user, System $system, ?PermissionInputs $inputs = null): bool
    {
        return $inputs?->isAdmin($system->id) ?? $system->isAdmin($user);
    }

    /**
     * System admins and module editors can update a module.
     */
    public function update(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        return $this->contentAuthorization->edit($user, $module, $inputs);
    }

    /**
     * Only system admins can delete a module.
     */
    public function delete(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        return $inputs?->isAdmin($module->system_id) ?? (bool) $module->system?->isAdmin($user);
    }
}
