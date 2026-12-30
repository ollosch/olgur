<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Data\GameImportManifest;
use App\Models\Module;
use App\Models\System;

final readonly class GameImportCoreReconciler
{
    public function reconcile(
        System $system,
        GameImportManifest $manifest,
        ImportReporter $reporter,
    ): ?Module {
        $existingCore = $system->modules()->where('is_core', true)->first();

        if ($manifest->synthesizeCore) {
            $coreModule = $existingCore
                ?? Module::query()->firstOrCreate(
                    ['system_id' => $system->id, 'slug' => 'core'],
                    ['name' => 'Core'],
                );

            $coreModule->is_core = true;
            $coreModule->sort_order = 0;
            $coreModule->save();

            $reporter->info(sprintf('No core module declared, using core module "%s".', $coreModule->slug));

            return $coreModule;
        }

        assert($manifest->manifestCoreSlug !== null);

        // A renamed core slug updates the existing core in place
        // instead of leaving the previous core behind as a duplicate
        // non-core module.
        if ($existingCore !== null && $existingCore->slug !== $manifest->manifestCoreSlug) {
            $slugInUse = Module::query()
                ->where('system_id', $system->id)
                ->where('slug', $manifest->manifestCoreSlug)
                ->exists();

            if (! $slugInUse) {
                $existingCore->slug = $manifest->manifestCoreSlug;
                $existingCore->save();
            }
        }

        // Clear existing core flags so moving the core between modules
        // cannot transiently violate the one-core unique index.
        Module::query()
            ->where('system_id', $system->id)
            ->where('is_core', true)
            ->update(['is_core' => false]);

        return null;
    }
}
