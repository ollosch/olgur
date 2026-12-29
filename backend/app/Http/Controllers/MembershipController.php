<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ProvisionMembership;
use App\Http\Requests\StoreMembershipRequest;
use App\Http\Requests\UpdateMembershipRequest;
use App\Http\Resources\AdminMembershipResource;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Support\StubbedPayments;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class MembershipController
{
    /**
     * Display all memberships for a system.
     */
    public function index(System $system): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [Membership::class, $system]);

        return AdminMembershipResource::collection(
            $system->memberships()->with('user')->oldest()->get()
        );
    }

    /**
     * Add a user to a system.
     */
    public function store(
        StoreMembershipRequest $request,
        System $system,
        ProvisionMembership $provisionMembership,
    ): AdminMembershipResource {
        $validated = $request->validated();

        /** @var User $member */
        $member = isset($validated['user_id'])
            ? User::query()->findOrFail($validated['user_id'])
            : $request->user();

        $isSelf = $member->id === $request->user()?->id;

        if ($isSelf) {
            unset($validated['admin']);
        }

        Gate::authorize('create', [Membership::class, $system, $member]);

        $existing = $system->memberships()->where('user_id', $member->id)->first();

        if ($existing !== null) {
            if ($isSelf && StubbedPayments::enabled()) {
                return new AdminMembershipResource($existing->loadMissing('user'));
            }

            abort(409, 'The user is already a member of this system.');
        }

        $coreModule = $system->coreModule();

        $membership = $provisionMembership->execute(
            $member,
            $system,
            admin: (bool) ($validated['admin'] ?? false),
            modules: $coreModule instanceof Module ? [$coreModule] : [],
        );

        return new AdminMembershipResource($membership->loadMissing('user'));
    }

    /**
     * Update a membership (grant/revoke admin or proofreader).
     */
    public function update(UpdateMembershipRequest $request, System $system, Membership $membership): AdminMembershipResource
    {
        Gate::authorize('update', $membership);

        $membership->update($request->validated());

        return new AdminMembershipResource($membership->loadMissing('user'));
    }

    /**
     * Remove a user from a system.
     */
    public function destroy(System $system, Membership $membership): Response
    {
        Gate::authorize('delete', $membership);

        DB::transaction(function () use ($membership, $system): void {
            Subscription::query()
                ->where('user_id', $membership->user_id)
                ->whereIn('module_id', $system->modules()->select('id'))
                ->delete();

            $membership->delete();
        });

        return response()->noContent();
    }
}
