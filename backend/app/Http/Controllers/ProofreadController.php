<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Enums\ContentEntityType;
use App\Http\Requests\DeleteProofreadRequest;
use App\Http\Requests\StoreProofreadRequest;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final readonly class ProofreadController
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * Return the proofread status map for the system.
     */
    public function index(System $system): JsonResponse
    {
        Gate::authorize('viewAny', [Proofread::class, $system]);

        /** @var User $user */
        $user = Auth::user();

        return response()->json([
            'data' => $this->status($system, $user),
        ]);
    }

    /**
     * Record the current user's proofread of an entity (idempotent).
     */
    public function store(StoreProofreadRequest $request, System $system): JsonResponse
    {
        $validated = $request->validated();

        $entity = $request->resolvedEntity();

        /** @var Module $module */
        $module = $entity->module()->firstOrFail();

        Gate::authorize('create', [Proofread::class, $system, $module]);

        /** @var User $user */
        $user = $request->user();

        Proofread::query()->firstOrCreate([
            'user_id' => $user->id,
            'system_id' => $system->id,
            'entity_type' => $request->resolvedEntityType()->value,
            'entity_id' => $validated['entity_id'],
        ]);

        return response()->json([
            'data' => $this->status($system, $user),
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

        $entity = $request->resolvedEntity();

        /** @var Module $module */
        $module = $entity->module()->firstOrFail();

        /** @var User $user */
        $user = $request->user();

        $proofread = Proofread::query()
            ->where('system_id', $system->id)
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->where('user_id', $user->id)
            ->firstOrFail();

        Gate::authorize('delete', [Proofread::class, $proofread, $system, $module]);

        $proofread->delete();

        return response()->noContent();
    }

    /**
     * @return array{threshold: int, proofreads: array<string, array{count: int, me: bool}>}
     */
    private function status(System $system, User $user): array
    {
        /** @var Collection<int, object{entity_type: string, entity_id: string, proofread_count: int|string, me: int|string}> $aggregates */
        $aggregates = Proofread::query()
            ->where('system_id', $system->id)
            ->groupBy('entity_type', 'entity_id')
            ->select(['entity_type', 'entity_id'])
            ->selectRaw('COUNT(DISTINCT user_id) AS proofread_count')
            ->selectRaw('MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS me', [$user->id])
            ->toBase()
            ->get();

        /** @var array<string, list<string>> $idsByType */
        $idsByType = [];
        foreach ($aggregates as $aggregate) {
            $idsByType[(string) $aggregate->entity_type][] = (string) $aggregate->entity_id;
        }

        $moduleByEntity = $this->entityModules($idsByType);
        $viewableModuleIds = $this->contentAuthorization
            ->viewableDraftModules($system, $user)
            ->get()
            ->map(static fn (Module $module): string => $module->id)
            ->all();

        $statuses = [];

        foreach ($aggregates as $aggregate) {
            $key = $aggregate->entity_type.':'.$aggregate->entity_id;
            $moduleId = $moduleByEntity[$key] ?? null;
            if ($moduleId === null) {
                continue;
            }

            if (! in_array($moduleId, $viewableModuleIds, true)) {
                continue;
            }

            $statuses[$key] = [
                'count' => (int) $aggregate->proofread_count,
                'me' => (int) $aggregate->me === 1,
            ];
        }

        return [
            'threshold' => $system->config?->proofreadThreshold() ?? 3,
            'proofreads' => $statuses,
        ];
    }

    /**
     * Resolve proofread entity module ids in one query per entity type.
     *
     * @param  array<string, list<string>>  $idsByType
     * @return array<string, string>
     */
    private function entityModules(array $idsByType): array
    {
        $map = [];

        foreach (ContentEntityType::cases() as $entityType) {
            $ids = $idsByType[$entityType->value] ?? [];
            if ($ids === []) {
                continue;
            }

            $modelClass = $entityType->modelClass();

            foreach ($modelClass::query()->whereIn('id', $ids)->get(['id', 'module_id']) as $entity) {
                $map[$entityType->value.':'.$entity->id] = $entity->module_id;
            }
        }

        return $map;
    }
}
