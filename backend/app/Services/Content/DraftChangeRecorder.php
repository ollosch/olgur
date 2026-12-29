<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\User;

/**
 * Records one Draft change and advances the owning Module's draft revision.
 */
final readonly class DraftChangeRecorder
{
    /**
     * @param  'create'|'update'|'delete'  $changeType
     * @param  array<string, mixed>|null  $contentBefore
     * @param  array<string, mixed>|null  $contentAfter
     */
    public function record(
        Module $module,
        User $user,
        ContentEntityType $entityType,
        string $entityId,
        string $changeType,
        DraftChangeClassification $classification,
        ?array $contentBefore,
        ?array $contentAfter,
    ): void {
        $module->draftChanges()->create([
            'entity_type' => $entityType->value,
            'entity_id' => $entityId,
            'change_type' => $changeType,
            'classification' => $classification,
            'content_before' => $contentBefore,
            'content_after' => $contentAfter,
            'changed_by' => $user->id,
            'changed_at' => now(),
        ]);

        $module->increment('draft_revision');
    }
}
