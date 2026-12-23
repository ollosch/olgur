<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;

final readonly class GameDatumPolicy
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * Readers with Draft access can view game data.
     */
    public function viewAny(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Readers with Draft access can view a game datum.
     */
    public function view(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->viewDraft($user, $module);
    }

    /**
     * Module editors and system admins can create game data.
     */
    public function create(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can update game data.
     */
    public function update(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Module editors and system admins can delete game data.
     */
    public function delete(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }
}
