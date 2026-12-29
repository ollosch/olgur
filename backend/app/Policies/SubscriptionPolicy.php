<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionInputs;
use App\Support\StubbedPayments;

final class SubscriptionPolicy
{
    /**
     * System admins and module editors can view all subscriptions for a module.
     */
    public function viewAny(User $user, Module $module): bool
    {
        /** @var System|null $system */
        $system = $module->system;

        if ($system instanceof System && $system->isAdmin($user)) {
            return true;
        }

        return $module->isEditor($user);
    }

    /**
     * System admins can subscribe users to modules in their system. When
     * stubbed payments are enabled, a user may also subscribe themselves
     * (self-service subscribe). They can never grant themselves editor; the
     * controller and request exclude it.
     */
    public function create(User $user, System $system, ?User $subscriber = null): bool
    {
        if ($this->manage($user, $system)) {
            return true;
        }

        return StubbedPayments::enabled()
            && $subscriber instanceof User
            && $subscriber->id === $user->id;
    }

    /**
     * System admins can manage subscriptions in their system.
     */
    public function manage(User $user, System $system, ?PermissionInputs $inputs = null): bool
    {
        return $inputs?->isAdmin($system->id) ?? $system->isAdmin($user);
    }

    /**
     * System admins can promote/demote members in their system.
     */
    public function update(User $user, Subscription $subscription, System $system): bool
    {
        return $this->manage($user, $system);
    }

    /**
     * System admins can unsubscribe users from modules in their system. When
     * stubbed payments are enabled, a user may also unsubscribe themselves
     * (self-service unsubscribe).
     */
    public function delete(User $user, Subscription $subscription, System $system): bool
    {
        if ($this->manage($user, $system)) {
            return true;
        }

        return StubbedPayments::enabled()
            && $subscription->isSubscriber($user);
    }
}
