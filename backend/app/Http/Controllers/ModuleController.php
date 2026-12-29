<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ProvisionMembership;
use App\Http\Requests\StoreModuleRequest;
use App\Http\Requests\UpdateModuleRequest;
use App\Http\Resources\ModuleResource;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\PermissionMap;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

final readonly class ModuleController
{
    public function __construct(private PermissionMap $permissionMap) {}

    /**
     * Display a listing of modules for the given system.
     */
    public function index(System $system, #[CurrentUser] User $user): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [Module::class, $system]);

        $modules = $system->modules;
        $permissionMaps = $this->permissionMap->moduleMaps($user, $system, $modules);

        return ModuleResource::collection($modules->map(
            fn (Module $module): ModuleResource => new ModuleResource($module, $permissionMaps[$module->id], $system),
        ));
    }

    /**
     * Store a newly created module within the given system.
     */
    public function store(
        StoreModuleRequest $request,
        System $system,
        ProvisionMembership $provisionMembership,
    ): ModuleResource {
        Gate::authorize('create', [Module::class, $system]);

        $module = $system->modules()->create($request->modulePayload());

        /** @var User $creator */
        $creator = $request->user();

        $provisionMembership->execute(
            $creator,
            $system,
            modules: [$module],
            editor: true,
        );

        return new ModuleResource($module, null, $system);
    }

    /**
     * Display the specified module.
     */
    public function show(System $system, Module $module): ModuleResource
    {
        Gate::authorize('view', $module);

        return new ModuleResource($module, null, $system);
    }

    /**
     * Update the specified module.
     */
    public function update(UpdateModuleRequest $request, System $system, Module $module): ModuleResource
    {
        Gate::authorize('update', $module);

        $module->update($request->modulePayload($module));

        return new ModuleResource($module, null, $system);
    }

    /**
     * Remove the specified module.
     */
    public function destroy(System $system, Module $module): Response
    {
        Gate::authorize('delete', $module);

        abort_if($module->is_core, 422, 'Core modules cannot be deleted.');

        $module->delete();

        return response()->noContent();
    }
}
