<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\ContentAuthorization;

final readonly class ModuleDraftChangePolicy
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * Only system admins and the module's editors may review draft provenance.
     */
    public function viewAny(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }

    /**
     * Only system admins and the module's editors may reclassify draft changes.
     */
    public function update(User $user, System $system, Module $module): bool
    {
        return $this->contentAuthorization->edit($user, $module);
    }
}
