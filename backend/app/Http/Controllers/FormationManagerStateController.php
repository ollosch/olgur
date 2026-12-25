<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\UpdateFormationManagerStateRequest;
use App\Http\Resources\ToolStateResource;
use App\Models\Module;
use App\Models\System;
use App\Models\ToolState;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final class FormationManagerStateController
{
    /**
     * Return the current user's saved Formation Manager state for the module.
     */
    public function show(System $system, Module $module): JsonResponse|ToolStateResource
    {
        Gate::authorize('view', [ToolState::class, $module]);

        /** @var User $user */
        $user = Auth::user();
        $state = $this->findState($module, $user);

        if (! $state instanceof ToolState) {
            return response()->json(['data' => null]);
        }

        return new ToolStateResource($state);
    }

    /**
     * Save the current user's single Formation Manager state for the module.
     */
    public function update(
        UpdateFormationManagerStateRequest $request,
        System $system,
        Module $module,
    ): ToolStateResource {
        Gate::authorize('update', [ToolState::class, $module]);

        /** @var User $user */
        $user = $request->user();

        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        /** @var array<mixed> $content */
        $content = $validated['content'];

        $state = $this->findState($module, $user);

        if (! $state instanceof ToolState) {
            $name = ToolState::DEFAULT_FORMATION_MANAGER_NAME;
            if (array_key_exists('name', $validated)) {
                /** @var string $submittedName */
                $submittedName = $validated['name'];
                $name = $submittedName;
            }

            $state = new ToolState();
            $state->user_id = $user->id;
            $state->module_id = $module->id;
            $state->tool = ToolState::TOOL_FORMATION_MANAGER;
            $state->name = $name;
            $state->content = $content;
        } else {
            $state->content = $content;
            if (array_key_exists('name', $validated)) {
                /** @var string $submittedName */
                $submittedName = $validated['name'];
                $state->name = $submittedName;
            }
        }

        $state->save();

        return new ToolStateResource($state);
    }

    private function findState(Module $module, User $user): ?ToolState
    {
        return ToolState::query()
            ->where('user_id', $user->id)
            ->where('module_id', $module->id)
            ->where('tool', ToolState::TOOL_FORMATION_MANAGER)
            ->first();
    }
}
