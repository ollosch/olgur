<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Shared authorization decisions for Draft content (Rules, Index entries, Game
 * data) and Draft changes.
 *
 * Single-module decisions rely on Gate::before() for the global super_admin
 * bypass. Query-level Module scopes include super_admin explicitly because the
 * bypass cannot be evaluated per row.
 */
final readonly class ContentAuthorization
{
    /**
     * Whether the user may read the module's Draft content.
     *
     * System admins read every module in their system without a Subscription.
     * An Editor elsewhere in the system may read the modules they subscribe to,
     * including Core. A legacy Proofreader flag grants no Draft read.
     */
    public function viewDraft(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isAdmin($module->system_id) ?? ($module->system?->isAdmin($user) === true)) {
            return true;
        }

        if (! ($inputs?->isSubscriber($module->id) ?? $module->isSubscriber($user))) {
            return false;
        }

        return $inputs?->hasEditorSubscription($module->system_id) ?? ($module->system?->hasEditorSubscription($user) === true);
    }

    /**
     * Modules in the system whose Draft content the user may view.
     *
     * System admins and super admins see every Module; other users see the
     * Modules they subscribe to in that system.
     *
     * @return Builder<Module>
     */
    public function viewableDraftModules(System $system, User $user): Builder
    {
        /** @var Builder<Module> $modules */
        $modules = $system->modules()->getQuery();

        if ($user->super_admin || $system->isAdmin($user)) {
            return $modules;
        }

        return $modules->whereHas('subscriptions', function (Builder $query) use ($user): void {
            $query->where('user_id', $user->id);
        });
    }

    /**
     * Whether the user may create, update, or delete Draft content and
     * reclassify Draft changes: module editors and system admins.
     */
    public function edit(User $user, Module $module, ?PermissionInputs $inputs = null): bool
    {
        if ($inputs?->isEditor($module->id) ?? $module->isEditor($user)) {
            return true;
        }

        return $inputs?->isAdmin($module->system_id) ?? ($module->system?->isAdmin($user) === true);
    }
}
