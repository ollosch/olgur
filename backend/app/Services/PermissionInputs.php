<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Preloaded current-user access facts for one permission-map listing request.
 *
 * Policies use these inputs instead of issuing per-System or per-Module
 * queries. When no inputs are supplied, policies fall back to their normal
 * model queries.
 */
final readonly class PermissionInputs
{
    /**
     * @param  array<string, array{admin: bool, proofreader: bool}>  $membershipsBySystem
     * @param  array<string, bool>  $subscriptionsByModule
     * @param  array<string, bool>  $releasedModules
     * @param  array<string, bool>  $systemsWithEditorSubscription
     */
    private function __construct(
        private array $membershipsBySystem,
        private array $subscriptionsByModule,
        private array $releasedModules,
        private array $systemsWithEditorSubscription,
    ) {}

    /**
     * Resolve system-level membership facts for the given systems in one query.
     *
     * @param  Collection<int, System>  $systems
     */
    public static function forSystems(User $user, Collection $systems): self
    {
        /** @var array<int, string> $systemIds */
        $systemIds = $systems->map(static fn (System $system): string => $system->id)->all();

        $membershipsBySystem = self::membershipsBySystem($user, $systemIds);

        return new self($membershipsBySystem, [], [], []);
    }

    /**
     * Resolve all permission-map inputs for a system's modules with bounded queries.
     *
     * @param  Collection<int, Module>  $modules
     */
    public static function forModules(User $user, System $system, Collection $modules): self
    {
        $moduleIds = $modules->pluck('id');

        $membershipsBySystem = self::membershipsBySystem($user, [$system->id]);

        $subscriptionsByModule = [];
        $subscriptions = Subscription::query()
            ->where('user_id', $user->id)
            ->whereIn('module_id', $moduleIds)
            ->get();
        foreach ($subscriptions as $subscription) {
            $subscriptionsByModule[$subscription->module_id] = $subscription->editor;
        }

        $releasedModules = [];
        /** @var array<int, string> $releasedModuleIds */
        $releasedModuleIds = ModuleVersion::query()
            ->whereIn('module_id', $moduleIds)
            ->whereNotNull('released_at')
            ->distinct()
            ->pluck('module_id')
            ->all();
        foreach ($releasedModuleIds as $moduleId) {
            $releasedModules[$moduleId] = true;
        }

        return new self(
            $membershipsBySystem,
            $subscriptionsByModule,
            $releasedModules,
            [$system->id => $system->hasEditorSubscription($user)],
        );
    }

    public function isMember(string $systemId): bool
    {
        return array_key_exists($systemId, $this->membershipsBySystem);
    }

    public function isAdmin(string $systemId): bool
    {
        return $this->membershipsBySystem[$systemId]['admin'] ?? false;
    }

    public function isProofreader(string $systemId): bool
    {
        return $this->membershipsBySystem[$systemId]['proofreader'] ?? false;
    }

    public function hasEditorSubscription(string $systemId): bool
    {
        return $this->systemsWithEditorSubscription[$systemId] ?? false;
    }

    public function isSubscriber(string $moduleId): bool
    {
        return array_key_exists($moduleId, $this->subscriptionsByModule);
    }

    public function isEditor(string $moduleId): bool
    {
        return $this->subscriptionsByModule[$moduleId] ?? false;
    }

    public function hasReleasedVersion(string $moduleId): bool
    {
        return $this->releasedModules[$moduleId] ?? false;
    }

    /**
     * @param  array<int, string>  $systemIds
     * @return array<string, array{admin: bool, proofreader: bool}>
     */
    private static function membershipsBySystem(User $user, array $systemIds): array
    {
        $memberships = Membership::query()
            ->where('user_id', $user->id)
            ->whereIn('system_id', $systemIds)
            ->get();

        $membershipsBySystem = [];
        foreach ($memberships as $membership) {
            $membershipsBySystem[$membership->system_id] = [
                'admin' => $membership->admin,
                'proofreader' => $membership->proofreader,
            ];
        }

        return $membershipsBySystem;
    }
}
