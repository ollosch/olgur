<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\System;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

final class MediaController
{
    /**
     * Serve a media image from local storage for the given system and module.
     *
     * The route stays unauthenticated at the routing layer. Unauthenticated
     * callers may only read media from a publicly available system's released
     * module; authenticated callers may access any existing media.
     */
    public function show(
        Request $request,
        string $system,
        string $module,
        string $category,
        string $filename,
    ): Response {
        abort_unless($this->isSlug($system) && $this->isSlug($module), 404);
        abort_unless(in_array($category, ['rules', 'units', 'tables'], true), 404);
        abort_unless((bool) preg_match('/^[\w.\-]+\.png$/i', $filename), 404);

        $systemModel = System::query()->where('slug', $system)->first();
        abort_if($systemModel === null, 404);

        $moduleModel = $systemModel->modules()->where('slug', $module)->first();
        abort_if($moduleModel === null, 404);

        $isPublic = $systemModel->isPubliclyAvailable()
            && $moduleModel->latestReleasedVersion() !== null;

        abort_if($request->user() === null && ! $isPublic, 404);

        $path = sprintf('images/%s/%s/%s/%s', $system, $module, $category, $filename);

        abort_unless(Storage::disk('local')->exists($path), 404);

        /** @var string $contents */
        $contents = Storage::disk('local')->get($path);

        return response($contents, 200, [
            'Content-Type' => 'image/png',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => $isPublic
                ? 'public, max-age=31536000, immutable'
                : 'private, no-store',
        ]);
    }

    private function isSlug(string $value): bool
    {
        return preg_match('/^[A-Za-z0-9_-]+$/', $value) === 1;
    }
}
