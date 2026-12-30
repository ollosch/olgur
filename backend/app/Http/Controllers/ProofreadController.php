<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\DeleteProofreadRequest;
use App\Http\Requests\StoreProofreadRequest;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use App\Services\ProofreadReset;
use App\Services\ProofreadStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final readonly class ProofreadController
{
    public function __construct(
        private ProofreadStatus $proofreadStatus,
        private ProofreadReset $proofreadReset,
    ) {}

    /**
     * Return the proofread status map for the system.
     */
    public function index(System $system): JsonResponse
    {
        Gate::authorize('viewAny', [Proofread::class, $system]);

        /** @var User $user */
        $user = Auth::user();

        return response()->json([
            'data' => $this->proofreadStatus->forSystem($system, $user),
        ]);
    }

    /**
     * Record the current user's proofread of an entity (idempotent).
     */
    public function store(StoreProofreadRequest $request, System $system): JsonResponse
    {
        $validated = $request->validated();

        /** @var User $user */
        $user = $request->user();

        Proofread::query()->firstOrCreate([
            'user_id' => $user->id,
            'system_id' => $system->id,
            'entity_type' => $request->resolvedEntityType()->value,
            'entity_id' => $validated['entity_id'],
        ]);

        return response()->json([
            'data' => $this->proofreadStatus->forSystem($system, $user),
        ], 201);
    }

    /**
     * Remove the current user's proofread of an entity.
     */
    public function destroy(
        DeleteProofreadRequest $request,
        System $system,
        string $entityType,
        string $entityId,
    ): Response {
        $request->validated();

        /** @var User $user */
        $user = $request->user();

        $proofread = Proofread::query()
            ->where('system_id', $system->id)
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->where('user_id', $user->id)
            ->firstOrFail();

        $proofread->delete();

        return response()->noContent();
    }

    /**
     * Clear every proofread mark for one Module's content entities.
     */
    public function reset(System $system, Module $module): Response
    {
        Gate::authorize('reset', [Proofread::class, $system]);

        $this->proofreadReset->reset($system, $module);

        return response()->noContent();
    }
}
