<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;

/**
 * Gate adapter for the content models whose authorization decisions live in
 * ContentAuthorization.
 */
final readonly class ContentPolicy
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * Readers with Draft access can list rules, index entries, and game data.
     */
    public function viewAny(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Readers with Draft access can view rules, index entries, and game data.
     */
    public function view(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Module editors and system admins can create rules, index entries, and game data.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can update content and reclassify draft changes.
     */
    public function update(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can delete rules, index entries, and game data.
     */
    public function delete(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Only system admins and module editors may review draft provenance.
     */
    public function viewDraftChanges(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }
}
