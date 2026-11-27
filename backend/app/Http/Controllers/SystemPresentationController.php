<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\SystemPresentationResource;
use App\Models\System;

final class SystemPresentationController
{
    /**
     * Return the redacted presentation view of a system for any authenticated
     * user, including non-members. Membership-gated policies are deliberately
     * not consulted here; the resource exposes only public presentation data.
     */
    public function show(System $system): SystemPresentationResource
    {
        $system->load(['modules.versions']);

        return new SystemPresentationResource($system);
    }
}
