<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ContentEntityType;
use App\Enums\GameDataType;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use Illuminate\Database\Eloquent\Collection;

/**
 * Resolves proofread targets against each Module's latest Released snapshot.
 *
 * Proofread marks attach to stable content entity ids and only latest Released
 * content is eligible. Rule targets are any released Rule (including parent
 * and container Rules), Index entry targets are root entries only, and Game
 * data targets are released Table, Vehicle, and Ordnance records only.
 */
final readonly class ProofreadTargets
{
    /**
     * Resolve one valid target in the System to its owning Module.
     */
    public function validTargetModule(System $system, ContentEntityType $entityType, string $entityId): ?Module
    {
        $moduleId = $this->validTargetModuleIds(
            $system->modules()->get(),
            [$entityType->value => [$entityId]],
        )[$entityType->value.':'.$entityId] ?? null;

        if ($moduleId === null) {
            return null;
        }

        return $system->modules()->whereKey($moduleId)->first();
    }

    /**
     * Map valid proofread target keys to owning Module ids for the given
     * Modules and candidate ids, using one query per entity type.
     *
     * @param  Collection<int, Module>  $modules
     * @param  array<string, list<string>>  $idsByType
     * @return array<string, string>
     */
    public function validTargetModuleIds(Collection $modules, array $idsByType): array
    {
        $modules->loadMissing('latestReleasedVersionRecord');

        /** @var array<string, string> $versionModules */
        $versionModules = [];
        foreach ($modules as $module) {
            $version = $module->latestReleasedVersion();
            if ($version instanceof ModuleVersion) {
                $versionModules[$version->id] = $module->id;
            }
        }

        if ($versionModules === []) {
            return [];
        }

        /** @var array<string, string> $map */
        $map = [];

        foreach (ContentEntityType::cases() as $entityType) {
            $ids = $idsByType[$entityType->value] ?? [];
            if ($ids === []) {
                continue;
            }

            $column = $entityType->stableIdColumn();
            $query = $entityType->versionModelClass()::query()
                ->whereIn('module_version_id', array_keys($versionModules))
                ->whereIn($column, $ids);

            if ($entityType === ContentEntityType::IndexEntry) {
                $query->whereNull('parent_id');
            }

            if ($entityType === ContentEntityType::GameDatum) {
                $query->whereIn('type', GameDataType::proofreadableValues());
            }

            foreach ($query->get(['module_version_id', $column]) as $row) {
                $versionId = $row->getAttribute('module_version_id');
                $stableId = $row->getAttribute($column);
                assert(is_string($versionId));
                assert(is_string($stableId));
                $moduleId = $versionModules[$versionId] ?? null;

                if ($moduleId !== null) {
                    $map[$entityType->value.':'.$stableId] = $moduleId;
                }
            }
        }

        return $map;
    }
}
