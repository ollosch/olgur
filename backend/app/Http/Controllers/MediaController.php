<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

final class MediaController
{
    /**
     * Serve a media image from local storage for the given system and module.
     */
    public function show(string $system, string $module, string $category, string $filename): Response
    {
        abort_unless($this->isSlug($system) && $this->isSlug($module), 404);
        abort_unless(in_array($category, ['rules', 'units', 'tables'], true), 404);
        abort_unless((bool) preg_match('/^[\w.\-]+\.png$/i', $filename), 404);

        $path = sprintf('images/%s/%s/%s/%s', $system, $module, $category, $filename);

        abort_unless(Storage::disk('local')->exists($path), 404);

        /** @var string $contents */
        $contents = Storage::disk('local')->get($path);

        return response($contents, 200, [
            'Content-Type' => 'image/png',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }

    private function isSlug(string $value): bool
    {
        return preg_match('/^[A-Za-z0-9_-]+$/', $value) === 1;
    }
}
