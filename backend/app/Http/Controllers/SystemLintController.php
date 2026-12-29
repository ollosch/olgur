<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ScanBrokenLinks;
use App\Http\Resources\BrokenReferenceResource;
use App\Models\System;
use App\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;

final class SystemLintController
{
    /**
     * Report dangling rule references across the system's draft content.
     */
    public function __invoke(System $system, ScanBrokenLinks $scan): AnonymousResourceCollection
    {
        Gate::authorize('lint', $system);

        /** @var User $user */
        $user = Auth::user();

        return BrokenReferenceResource::collection($scan->execute($system, $user));
    }
}
