<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\DeleteProofreadRequest;
use App\Http\Requests\StoreProofreadRequest;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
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
            'entity_type' => $validated['entity_type'],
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
        $proofreads = Proofread::query()
            ->where('system_id', $system->id)
            ->get(['user_id', 'entity_type', 'entity_id']);

        /** @var array<string, list<string>> $idsByType */
        $idsByType = [];
        foreach ($proofreads as $proofread) {
            $idsByType[$proofread->entity_type][] = $proofread->entity_id;
        }

        $moduleByEntity = $this->entityModules($idsByType);
        $viewableModuleIds = $this->contentAuthorization
            ->viewableDraftModules($system, $user)
            ->get()
            ->map(static fn (Module $module): string => $module->id)
            ->all();

        $visible = $proofreads->filter(
            function (Proofread $proofread) use ($moduleByEntity, $viewableModuleIds): bool {
                $key = $proofread->entity_type.':'.$proofread->entity_id;
                $moduleId = $moduleByEntity[$key] ?? null;

                return $moduleId !== null && in_array($moduleId, $viewableModuleIds, true);
            },
        );

        $statuses = [];

        foreach ($visible->groupBy(
            fn (Proofread $proofread): string => $proofread->entity_type.':'.$proofread->entity_id,
        ) as $key => $rows) {
            $statuses[(string) $key] = [
                'count' => $rows->pluck('user_id')->unique()->count(),
                'me' => $rows->contains(fn (Proofread $row): bool => $row->user_id === $user->id),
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

        /** @var array<string, class-string<Rule|IndexEntry|GameDatum>> $entityModels */
        $entityModels = [
            Proofread::ENTITY_TYPE_RULE => Rule::class,
            Proofread::ENTITY_TYPE_INDEX_ENTRY => IndexEntry::class,
            Proofread::ENTITY_TYPE_GAME_DATUM => GameDatum::class,
        ];

        foreach ($entityModels as $entityType => $modelClass) {
            $ids = $idsByType[$entityType] ?? [];
            if ($ids === []) {
                continue;
            }

            foreach ($modelClass::query()->whereIn('id', $ids)->get(['id', 'module_id']) as $entity) {
                $map[$entityType.':'.$entity->id] = $entity->module_id;
            }
        }

        return $map;
    }
}
