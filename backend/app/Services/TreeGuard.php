<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ContentEntityType;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Rules\ValidTreeParent;
use Illuminate\Validation\ValidationException;

/**
 * Owns the shared parent invariant for the Rule and Index-entry trees: a
 * parent must belong to the same Module and cannot be the record itself or one
 * of its descendants.
 */
final class TreeGuard
{
    public const string INVALID_PARENT_MESSAGE = 'The selected parent is not valid for this tree.';

    public function parentRule(ContentEntityType $entityType, Module $module, ?string $recordId = null): ValidTreeParent
    {
        return new ValidTreeParent($this, $entityType, $module, $recordId);
    }

    public function assertValidParent(
        ContentEntityType $entityType,
        Module $module,
        mixed $parentId,
        ?string $recordId = null,
    ): void {
        if ($parentId === null) {
            return;
        }

        if (! is_string($parentId) || ! $this->allowsParent($entityType, $module, $parentId, $recordId)) {
            throw ValidationException::withMessages([
                'parent_id' => self::INVALID_PARENT_MESSAGE,
            ]);
        }
    }

    public function allowsParent(ContentEntityType $entityType, Module $module, string $parentId, ?string $recordId = null): bool
    {
        $modelClass = $entityType->modelClass();

        $candidate = $modelClass::query()
            ->where('module_id', $module->id)
            ->whereKey($parentId)
            ->first();

        if (! $candidate instanceof Rule && ! $candidate instanceof IndexEntry) {
            return false;
        }

        if ($recordId === null) {
            return true;
        }

        if ($candidate->id === $recordId) {
            return false;
        }

        $ancestorId = $candidate->parent_id;

        while ($ancestorId !== null) {
            if ($ancestorId === $recordId) {
                return false;
            }

            /** @var Rule|IndexEntry|null $ancestor */
            $ancestor = $modelClass::query()
                ->where('module_id', $module->id)
                ->whereKey($ancestorId)
                ->first();

            $ancestorId = $ancestor?->parent_id;
        }

        return true;
    }
}
