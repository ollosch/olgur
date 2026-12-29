<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Membership;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionInputs;
use App\Support\StubbedPayments;

final class MembershipPolicy
{
    /**
     * System admins can list memberships for their system.
     */
    public function viewAny(User $user, System $system, ?PermissionInputs $inputs = null): bool
    {
        return $inputs?->isAdmin($system->id) ?? $system->isAdmin($user);
    }

    /**
     * System admins can add members to their system. When stubbed payments are
     * enabled, a user may also add themselves (self-service join). They can
     * never grant themselves elevated roles; the controller strips `admin`.
     */
    public function create(User $user, System $system, ?User $member = null): bool
    {
        if ($system->isAdmin($user)) {
            return true;
        }

        return StubbedPayments::enabled()
            && $member instanceof User
            && $member->id === $user->id;
    }

    /**
     * System admins can promote/demote members in their system.
     */
    public function update(User $user, Membership $membership): bool
    {
        return (bool) $membership->system?->isAdmin($user);
    }

    /**
     * System admins can remove any member from their system.
     * Members can remove themselves from a system.
     */
    public function delete(User $user, Membership $membership): bool
    {
        if ($membership->system?->isAdmin($user)) {
            return true;
        }

        return $membership->isMember($user);
    }
}
