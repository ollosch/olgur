<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Policies\ModulePolicy;

/**
 * Computes the current-user permission map exposed to the frontend.
 *
 * Backend policies remain the authoritative source of truth for every request;
 * this map is a read-only projection of the same role facts, serialized so the
 * frontend can gate actions and choose each module's content source without
 * inspecting role flags itself.
 */
final readonly class PermissionMap
{
    public function __construct(private ModulePolicy $modulePolicy) {}

    /**
     * System-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function system(User $user, System $system): array
    {
        $isAdmin = $user->super_admin || $system->isAdmin($user);

        return [
            'system.manage' => $isAdmin,
            'membership.manage' => $isAdmin,
            'module.create' => $isAdmin,
        ];
    }

    /**
     * Module-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function module(User $user, System $system, Module $module): array
    {
        if ($user->super_admin) {
            return $this->allModulePermissions(true);
        }

        $isAdmin = $system->isAdmin($user);
        $isProofreader = $system->isProofreader($user);
        $isEditor = $module->isEditor($user);
        $isSubscriber = $module->isSubscriber($user);
        $canReadDraft = $this->modulePolicy->viewDraft($user, $module);
        $canMutateModule = $isAdmin || $isEditor;
        $hasReleasedSnapshot = $module->versions()->whereNotNull('released_at')->exists();

        return [
            'module.update' => $canMutateModule,
            'module.delete' => $isAdmin,
            'content.view_draft' => $canReadDraft,
            'content.view_released' => $hasReleasedSnapshot && ($isSubscriber || $isAdmin),
            'content.edit' => $canMutateModule,
            'content.proofread' => $isAdmin || $isProofreader,
            'version.publish' => $canMutateModule,
            'version.amend_latest' => $canMutateModule,
            'subscription.manage' => $isAdmin,
        ];
    }

    /**
     * @return array<string, bool>
     */
    private function allModulePermissions(bool $value): array
    {
        return [
            'module.update' => $value,
            'module.delete' => $value,
            'content.view_draft' => $value,
            'content.view_released' => $value,
            'content.edit' => $value,
            'content.proofread' => $value,
            'version.publish' => $value,
            'version.amend_latest' => $value,
            'subscription.manage' => $value,
        ];
    }
}
