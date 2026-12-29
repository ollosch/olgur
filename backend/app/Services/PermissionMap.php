<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Policies\MembershipPolicy;
use App\Policies\ModulePolicy;
use App\Policies\ModuleVersionPolicy;
use App\Policies\ProofreadPolicy;
use App\Policies\SubscriptionPolicy;
use App\Policies\SystemPolicy;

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
        private MembershipPolicy $membershipPolicy,
        private ModulePolicy $modulePolicy,
        private ModuleVersionPolicy $moduleVersionPolicy,
        private ProofreadPolicy $proofreadPolicy,
        private SubscriptionPolicy $subscriptionPolicy,
        private SystemPolicy $systemPolicy,
    ) {}

    /**
     * System-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function system(User $user, System $system): array
    {
        // The map does not run through Gate::before(), so project the global
        // super_admin bypass explicitly.
        $superAdmin = $user->super_admin;

        return [
            'system.manage' => $superAdmin || $this->systemPolicy->update($user, $system),
            'membership.manage' => $superAdmin || $this->membershipPolicy->viewAny($user, $system),
            'module.create' => $superAdmin || $this->modulePolicy->create($user, $system),
        ];
    }

    /**
     * Module-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function module(User $user, System $system, Module $module): array
    {
        // The map does not run through Gate::before(), so project the global
        // super_admin bypass explicitly.
        if ($user->super_admin) {
            return $this->allModulePermissions(true);
        }

        return [
            'module.update' => $this->modulePolicy->update($user, $module),
            'module.delete' => $this->modulePolicy->delete($user, $module),
            'content.view_draft' => $this->contentAuthorization->viewDraft($user, $module),
            'content.view_released' => $this->moduleVersionPolicy->canReadReleasedContent($user, $module),
            'content.edit' => $this->contentAuthorization->edit($user, $module),
            'content.proofread' => $this->proofreadPolicy->canProofreadModule($user, $system, $module),
            'version.publish' => $this->moduleVersionPolicy->create($user, $module),
            'version.amend_latest' => $this->moduleVersionPolicy->amendLatest($user, $module),
            'subscription.manage' => $this->subscriptionPolicy->manage($user, $system),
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
