<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\User;

/**
 * Shared authorization decisions for Draft content (Rules, Index entries, Game
 * data) and Draft changes.
 *
 * The global super_admin bypass lives in Gate::before() and is intentionally
 * not reimplemented here.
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
    public function viewDraft(User $user, Module $module): bool
    {
        if ($module->system?->isAdmin($user) === true) {
            return true;
        }

        if (! $module->isSubscriber($user)) {
            return false;
        }

        return $module->system?->hasEditorSubscription($user) === true;
    }

    /**
     * Whether the user may create, update, or delete Draft content and
     * reclassify Draft changes: module editors and system admins.
     */
    public function edit(User $user, Module $module): bool
    {
        if ($module->isEditor($user)) {
            return true;
        }

        return $module->system?->isAdmin($user) === true;
    }
}
