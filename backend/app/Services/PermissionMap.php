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
use Illuminate\Support\Collection;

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
     * Batched system-level permission maps keyed by System id.
     *
     * @param  Collection<int, System>  $systems
     * @return array<string, array<string, bool>>
     */
    public function systemMaps(User $user, Collection $systems): array
    {
        $inputs = PermissionInputs::forSystems($user, $systems);
        $maps = [];

        foreach ($systems as $system) {
            $maps[$system->id] = $this->system($user, $system, $inputs);
        }

        return $maps;
    }

    /**
     * Batched module-level permission maps keyed by Module id.
     *
     * @param  Collection<int, Module>  $modules
     * @return array<string, array<string, bool>>
     */
    public function moduleMaps(User $user, System $system, Collection $modules): array
    {
        $inputs = PermissionInputs::forModules($user, $system, $modules);
        $maps = [];

        foreach ($modules as $module) {
            $maps[$module->id] = $this->module($user, $system, $module, $inputs);
        }

        return $maps;
    }

    /**
     * System-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function system(User $user, System $system, ?PermissionInputs $inputs = null): array
    {
        // The map does not run through Gate::before(), so project the global
        // super_admin bypass explicitly.
        $superAdmin = $user->super_admin;

        return [
            'system.manage' => $superAdmin || $this->systemPolicy->update($user, $system, $inputs),
            'membership.manage' => $superAdmin || $this->membershipPolicy->viewAny($user, $system, $inputs),
            'module.create' => $superAdmin || $this->modulePolicy->create($user, $system, $inputs),
        ];
    }

    /**
     * Module-level permissions for the given user.
     *
     * @return array<string, bool>
     */
    public function module(User $user, System $system, Module $module, ?PermissionInputs $inputs = null): array
    {
        // The map does not run through Gate::before(), so project the global
        // super_admin bypass explicitly.
        if ($user->super_admin) {
            return $this->allModulePermissions();
        }

        return [
            'module.update' => $this->modulePolicy->update($user, $module, $inputs),
            'module.delete' => $this->modulePolicy->delete($user, $module, $inputs),
            'content.view_draft' => $this->contentAuthorization->viewDraft($user, $module, $inputs),
            'content.view_released' => $this->moduleVersionPolicy->canReadReleasedContent($user, $module, $inputs),
            'content.edit' => $this->contentAuthorization->edit($user, $module, $inputs),
            'content.proofread' => $this->proofreadPolicy->canProofreadModule($user, $system, $module, $inputs),
            'version.publish' => $this->moduleVersionPolicy->create($user, $module, $inputs),
            'version.amend_latest' => $this->moduleVersionPolicy->amendLatest($user, $module, $inputs),
            'subscription.manage' => $this->subscriptionPolicy->manage($user, $system, $inputs),
        ];
    }

    /**
     * @return array<string, bool>
     */
    private function allModulePermissions(): array
    {
        return [
            'module.update' => true,
            'module.delete' => true,
            'content.view_draft' => true,
            'content.view_released' => true,
            'content.edit' => true,
            'content.proofread' => true,
            'version.publish' => true,
            'version.amend_latest' => true,
            'subscription.manage' => true,
        ];
    }
}
