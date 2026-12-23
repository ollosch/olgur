<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\DraftMutation;
use App\Http\Requests\ClassifyDraftChangeRequest;
use App\Http\Requests\StoreGameDatumRequest;
use App\Http\Requests\UpdateGameDatumRequest;
use App\Http\Resources\GameDatumResource;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final class GameDatumController
{
    /**
     * Display a listing of game data for the given module.
     */
    public function index(System $system, Module $module): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [GameDatum::class, $system, $module]);

        return GameDatumResource::collection(
            $module->gameData()->get()
        );
    }

    /**
     * Store a newly created game datum within the given module.
     */
    public function store(StoreGameDatumRequest $request, System $system, Module $module, DraftMutation $draftMutation): GameDatumResource
    {
        Gate::authorize('create', [GameDatum::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new GameDatumResource(
            $draftMutation->createGameDatum($module, $validated, $user, $classification)
        );
    }

    /**
     * Display the specified game datum.
     */
    public function show(System $system, Module $module, GameDatum $gameDatum): GameDatumResource
    {
        Gate::authorize('view', [GameDatum::class, $system, $module]);

        return new GameDatumResource($gameDatum);
    }

    /**
     * Update the specified game datum.
     */
    public function update(
        UpdateGameDatumRequest $request,
        System $system,
        Module $module,
        GameDatum $gameDatum,
        DraftMutation $draftMutation,
    ): GameDatumResource {
        Gate::authorize('update', [GameDatum::class, $system, $module]);

        $validated = $request->validated();

        $classification = $request->draftClassification();

        unset($validated['classification']);

        /** @var User $user */
        $user = Auth::user();

        return new GameDatumResource(
            $draftMutation->updateGameDatum($module, $gameDatum, $validated, $user, $classification)
        );
    }

    /**
     * Remove the specified game datum.
     */
    public function destroy(
        ClassifyDraftChangeRequest $request,
        System $system,
        Module $module,
        GameDatum $gameDatum,
        DraftMutation $draftMutation,
    ): Response {
        Gate::authorize('delete', [GameDatum::class, $system, $module]);

        /** @var User $user */
        $user = Auth::user();

        $draftMutation->deleteGameDatum($module, $gameDatum, $user, $request->draftClassification());

        return response()->noContent();
    }
}
