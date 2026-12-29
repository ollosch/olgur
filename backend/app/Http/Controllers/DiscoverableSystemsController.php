<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\DiscoverableSystemResource;
use App\Models\System;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class DiscoverableSystemsController
{
    /**
     * Display systems whose core module has a released version.
     */
    public function index(): AnonymousResourceCollection
    {
        $systems = System::query()
            ->publiclyAvailable()
            ->with('modules.latestReleasedVersionRecord')
            ->orderBy('name')
            ->get();

        return DiscoverableSystemResource::collection($systems);
    }
}
