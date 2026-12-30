<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;

/**
 * Clears every proofread mark owned by one Module's content entities.
 *
 * Module content ids come from the current Draft tables and from every
 * released snapshot of the Module, so older marks for content that has since
 * been removed from the Draft are cleared as well.
 */
final readonly class ProofreadReset
{
    public function reset(System $system, Module $module): void
    {
        foreach ($this->moduleEntityIds($module) as $entityType => $ids) {
            Proofread::query()
                ->where('system_id', $system->id)
                ->where('entity_type', $entityType)
                ->whereIn('entity_id', $ids)
                ->delete();
        }
    }

    /**
     * @return array<string, list<string>>
     */
    private function moduleEntityIds(Module $module): array
    {
        $versionIds = $this->stringIds($module->versions()->pluck('id')->all());

        /** @var array<string, list<string>> $idsByType */
        $idsByType = [];

        foreach (ContentEntityType::cases() as $entityType) {
            $column = $entityType->stableIdColumn();

            $draftIds = $this->stringIds(
                $entityType->modelClass()::query()
                    ->where('module_id', $module->id)
                    ->pluck('id')
                    ->all(),
            );

            $snapshotIds = $this->stringIds(
                $entityType->versionModelClass()::query()
                    ->whereIn('module_version_id', $versionIds)
                    ->whereNotNull($column)
                    ->pluck($column)
                    ->all(),
            );

            $idsByType[$entityType->value] = array_values(array_unique([
                ...$draftIds,
                ...$snapshotIds,
            ]));
        }

        return $idsByType;
    }

    /**
     * @param  array<mixed>  $values
     * @return list<string>
     */
    private function stringIds(array $values): array
    {
        $ids = [];

        foreach ($values as $value) {
            if (is_string($value)) {
                $ids[] = $value;
            }
        }

        return $ids;
    }
}
