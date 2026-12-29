<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;

final readonly class PendingSemanticGroups
{
    /**
     * Pending semantic draft-change groups keyed by "entity_type:entity_id",
     * preserving first-seen order from the explicit changed_at, id ordering so
     * grouping and derived release-note order are database-independent.
     *
     * @return array<string, array{entity_type: string, entity_id: string}>
     */
    public function forModule(Module $module): array
    {
        /** @var array<string, array{entity_type: string, entity_id: string}> $groups */
        $groups = [];

        $changes = $module->draftChanges()
            ->whereNull('module_version_id')
            ->where('classification', DraftChangeClassification::Semantic->value)
            ->oldest('changed_at')
            ->orderBy('id')
            ->get();

        foreach ($changes as $change) {
            /** @var ModuleDraftChange $change */
            $entityType = $change->entity_type->value;
            $key = $entityType.':'.$change->entity_id;

            if (! array_key_exists($key, $groups)) {
                $groups[$key] = [
                    'entity_type' => $entityType,
                    'entity_id' => $change->entity_id,
                ];
            }
        }

        return $groups;
    }
}
