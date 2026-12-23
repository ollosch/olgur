<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Policies\ModulePolicy;
use App\Policies\ProofreadPolicy;

/**
 * Computes the current-user permission map exposed to the frontend.
 *
 * Backend policies and the shared content-authorization decisions remain the
 * authoritative source of truth for every request; this map is a read-only
 * projection of those decisions, serialized so the frontend can gate actions
 * and choose each module's content source without inspecting role flags
 * itself.
 */
final readonly class PermissionMap
{
    public function __construct(
        private ContentAuthorization $contentAuthorization,
        private ModulePolicy $modulePolicy,
        private ProofreadPolicy $proofreadPolicy,
    ) {}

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
        $canEditContent = $this->contentAuthorization->edit($user, $module);
        $hasReleasedSnapshot = $module->versions()->whereNotNull('released_at')->exists();

        return [
            'module.update' => $this->modulePolicy->update($user, $module),
            'module.delete' => $this->modulePolicy->delete($user, $module),
            'content.view_draft' => $this->contentAuthorization->viewDraft($user, $module),
            'content.view_released' => $hasReleasedSnapshot && ($module->isSubscriber($user) || $isAdmin),
            'content.edit' => $canEditContent,
            'content.proofread' => $this->proofreadPolicy->viewAny($user, $system),
            'version.publish' => $canEditContent,
            'version.amend_latest' => $canEditContent,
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
