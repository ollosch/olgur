<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ProvisionMembership;
use App\Http\Requests\StoreSystemRequest;
use App\Http\Requests\UpdateSystemRequest;
use App\Http\Resources\SystemResource;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionMap;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final readonly class SystemController
{
    public function __construct(private PermissionMap $permissionMap) {}

    /**
     * Display systems the authenticated user belongs to.
     */
    public function index(#[CurrentUser] User $user): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', System::class);

        $systems = System::query()
            ->whereHas('memberships', fn (Builder $query): Builder => $query->where('user_id', $user->id))
            ->orderBy('name')
            ->get();

        $permissionMaps = $this->permissionMap->systemMaps($user, $systems);

        return SystemResource::collection($systems->map(
            fn (System $system): SystemResource => new SystemResource($system, $permissionMaps[$system->id]),
        ));
    }

    /**
     * Store a newly created system.
     */
    public function store(
        StoreSystemRequest $request,
        ProvisionMembership $provisionMembership,
    ): SystemResource {
        Gate::authorize('create', System::class);

        /** @var User $creator */
        $creator = $request->user();

        $system = DB::transaction(function () use ($request, $creator, $provisionMembership): System {
            $system = System::query()->create($request->systemPayload());

            // Every system has exactly one core module; auto-create it so the system
            // is immediately usable without an extra manual step.
            $coreModule = $system->modules()->create([
                'name' => 'Core',
                'slug' => 'core',
                'description' => '',
                'config' => [],
                'is_core' => true,
                'sort_order' => 0,
            ]);

            $provisionMembership->execute(
                $creator,
                $system,
                admin: true,
                modules: [$coreModule],
                editor: true,
            );

            return $system;
        });

        return new SystemResource($system);
    }

    /**
     * Display the specified system.
     */
    public function show(System $system): SystemResource
    {
        Gate::authorize('view', $system);

        return new SystemResource($system);
    }

    /**
     * Update the specified system.
     */
    public function update(UpdateSystemRequest $request, System $system): SystemResource
    {
        Gate::authorize('update', $system);

        $system->update($request->systemPayload($system));

        return new SystemResource($system);
    }

    /**
     * Remove the specified system.
     */
    public function destroy(System $system): Response
    {
        Gate::authorize('delete', $system);

        $system->delete();

        return response()->noContent();
    }
}
