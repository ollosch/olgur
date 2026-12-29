<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Models\Module;
use App\Models\System;

/**
 * Owns the fixed content-write locking order: System row -> Module row ->
 * version rows.
 */
final class ContentWriteLocks
{
    public function lockModule(Module $module): Module
    {
        return Module::query()->whereKey($module->id)->lockForUpdate()->firstOrFail();
    }

    /**
     * Rule mutations lock the System row only for global-number Systems, then
     * lock the Module row for the whole transaction.
     */
    public function lockRuleModule(Module $module): Module
    {
        $system = System::query()->whereKey($module->system_id)->firstOrFail();

        if ($system->config?->globalRuleNumbers === true) {
            $system = System::query()->whereKey($system->id)->lockForUpdate()->firstOrFail();
        }

        $lockedModule = $this->lockModule($module);
        $lockedModule->setRelation('system', $system);

        return $lockedModule;
    }

    /**
     * Publish and released back-edits always lock the System row before the
     * Module row; any version row locks are taken after this point.
     */
    public function lockSystemThenModule(Module $module): Module
    {
        $system = System::query()->whereKey($module->system_id)->lockForUpdate()->firstOrFail();

        $lockedModule = $this->lockModule($module);
        $lockedModule->setRelation('system', $system);

        return $lockedModule;
    }
}
