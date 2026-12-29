<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Models\ModuleVersion;
use Illuminate\Database\Eloquent\Model;

/**
 * Shared adapter behaviour driven by the `ContentEntityType` descriptor.
 */
abstract readonly class AbstractContentEntityAdapter implements ContentEntityAdapter
{
    /**
     * @return array<string, mixed>
     */
    final public function draftSnapshot(Model $entity): array
    {
        return $this->entityType()->draftSnapshot($entity);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    final public function releasedContent(ModuleVersion $version): array
    {
        return $this->entityType()->releasedContent($version);
    }

    /**
     * @param  array<string, mixed>  $fields
     */
    final public function applyBackEdit(ModuleVersion $version, string $entityId, array $fields): void
    {
        $versionModelClass = $this->entityType()->versionModelClass();

        $record = $versionModelClass::query()
            ->where('module_version_id', $version->id)
            ->where('id', $entityId)
            ->firstOrFail();

        $record->update($fields);
    }

    final public function deleteDraft(Model $entity): void
    {
        $entity->delete();
    }
}
