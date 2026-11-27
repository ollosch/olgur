<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\StoreMembershipRequest;
use App\Http\Requests\UpdateMembershipRequest;
use App\Http\Resources\MembershipResource;
use App\Models\Membership;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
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

        return MembershipResource::collection(
            $system->memberships()->with('user')->oldest()->get()
        );
    }

    /**
     * Add a user to a system.
     */
    public function store(StoreMembershipRequest $request, System $system): MembershipResource
    {
        $validated = $request->validated();

        /** @var User $member */
        $member = isset($validated['user_id'])
            ? User::query()->findOrFail($validated['user_id'])
            : $request->user();

        $isSelf = $member->id === $request->user()?->id;

        // If the user is adding themselves, they cannot self-assign admin
        if ($isSelf) {
            unset($validated['admin']);
        }

        $existing = $system->memberships()->where('user_id', $member->id)->first();

        if ($existing !== null) {
            // Self-service joins are idempotent; an admin adding an existing
            // member is still a conflict.
            if ($isSelf && config('payments.stubbed')) {
                return new MembershipResource($existing);
            }

            abort(409, 'The user is already a member of this system.');
        }

        Gate::authorize('create', [Membership::class, $system, $member]);

        $membership = $system->memberships()->create([
            'user_id' => $member->id,
            'admin' => $validated['admin'] ?? false,
        ]);

        // Every member is always subscribed to the system's core module.
        $coreModule = $system->modules()->where('is_core', true)->first();

        // TODO: What if coreModule IS null? That shouldn't happen, but we might want to handle it explicitly.
        //       Otherwise, we return a Membership resource without subscribing to the core module.
        if ($coreModule !== null) {
            $coreModule->subscriptions()->firstOrCreate(['user_id' => $member->id]);
        }

        return new MembershipResource($membership);
    }

    /**
     * Update a membership (promote/demote admin).
     */
    public function update(UpdateMembershipRequest $request, System $system, Membership $membership): MembershipResource
    {
        Gate::authorize('update', $membership);

        $membership->update($request->validated());

        return new MembershipResource($membership);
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
