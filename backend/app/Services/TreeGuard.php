<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Rules\ValidTreeParent;
use Illuminate\Support\Facades\DB;

/**
 * Owns the shared parent invariant for the Rule and Index-entry trees: a
 * parent must belong to the same Module and cannot be the record itself or one
 * of its descendants.
 */
final class TreeGuard
{
    public function parentRule(string $table, Module $module, ?string $recordId = null): ValidTreeParent
    {
        return new ValidTreeParent($this, $table, $module, $recordId);
    }

    public function allowsParent(string $table, Module $module, string $parentId, ?string $recordId = null): bool
    {
        /** @var object{id: string, module_id: string, parent_id: string|null}|null $candidate */
        $candidate = DB::table($table)
            ->where('id', $parentId)
            ->first(['id', 'module_id', 'parent_id']);

        if ($candidate === null || $candidate->module_id !== $module->id) {
            return false;
        }

        if ($recordId === null) {
            return true;
        }

        $ancestorId = $candidate->id;

        while ($ancestorId !== null) {
            if ($ancestorId === $recordId) {
                return false;
            }

            /** @var object{parent_id: string|null}|null $ancestor */
            $ancestor = DB::table($table)
                ->where('id', $ancestorId)
                ->first(['parent_id']);

            $ancestorId = $ancestor?->parent_id;
        }

        return true;
    }
}
