<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\SystemPresentationResource;
use App\Models\System;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;

final class SystemPresentationController
{
    /**
     * Return the redacted presentation view of a system for any authenticated
     * user, including non-members. Non-members may only load publicly available
     * systems and receive released Modules only; members keep membership-gated
     * metadata for every Module.
     */
    public function show(System $system, #[CurrentUser] User $user): SystemPresentationResource
    {
        $isMember = $system->isMember($user);

        abort_if(! $isMember && ! $system->isPubliclyAvailable(), 404);

        $system->load(['modules.versions']);

        return new SystemPresentationResource($system, $isMember);
    }
}
