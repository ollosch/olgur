<?php

declare(strict_types=1);

namespace Tests\Support;

final class GameImportTestHelpers
{
    /**
     * Create a temporary game directory containing an index.json and data files.
     *
     * @param  array<string, mixed>  $manifest
     * @param  array<string, array<int, array<string, mixed>>>  $dataFiles  keyed by relative path
     * @return string The directory path
     */
    public static function makeGameDir(array $manifest, array $dataFiles = []): string
    {
        $dir = sys_get_temp_dir().'/game_'.uniqid('', true);
        mkdir($dir, 0o755, true);

        file_put_contents($dir.'/index.json', json_encode($manifest));

        foreach ($dataFiles as $relPath => $data) {
            file_put_contents($dir.'/'.$relPath, json_encode($data));
        }

        return $dir;
    }

    public static function removeGameDir(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }

        foreach ((array) scandir($dir) as $entry) {
            if ($entry === '.') {
                continue;
            }

            if ($entry === '..') {
                continue;
            }

            $full = $dir.'/'.$entry;
            is_dir($full) ? self::removeGameDir($full) : unlink($full);
        }

        rmdir($dir);
    }
}
