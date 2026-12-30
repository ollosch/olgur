<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Builds the proofread status map for a System and caller.
 */
final readonly class ProofreadStatus
{
    public function __construct(
        private ContentAuthorization $contentAuthorization,
        private ProofreadTargets $targets,
    ) {}

    /**
     * @return array{threshold: int, proofreads: array<string, array{count: int, me: bool}>}
     */
    public function forSystem(System $system, User $user): array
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

        $statuses = [];

        if ($aggregates->isNotEmpty()) {
            /** @var array<string, list<string>> $idsByType */
            $idsByType = [];
            foreach ($aggregates as $aggregate) {
                $idsByType[(string) $aggregate->entity_type][] = (string) $aggregate->entity_id;
            }

            $viewableModules = $this->contentAuthorization
                ->viewableDraftModules($system, $user)
                ->get();
            $moduleIds = $this->targets->validTargetModuleIds($viewableModules, $idsByType);

            foreach ($aggregates as $aggregate) {
                $key = $aggregate->entity_type.':'.$aggregate->entity_id;
                if (! isset($moduleIds[$key])) {
                    continue;
                }

                $statuses[$key] = [
                    'count' => (int) $aggregate->proofread_count,
                    'me' => (int) $aggregate->me === 1,
                ];
            }
        }

        return [
            'threshold' => $system->config?->proofreadThreshold() ?? 3,
            'proofreads' => $statuses,
        ];
    }
}
