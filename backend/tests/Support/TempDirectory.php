<?php

declare(strict_types=1);

namespace Tests\Support;

use RuntimeException;

final class TempDirectory
{
    private bool $removed = false;

    private function __construct(private readonly string $path) {}

    public function __destruct()
    {
        $this->remove();
    }

    public static function create(string $prefix = 'olgur_test_', ?string $basePath = null): self
    {
        $root = mb_rtrim($basePath ?? sys_get_temp_dir(), '/');
        $path = $root.'/'.$prefix.uniqid('', true);

        throw_if(! mkdir($path, 0o755, true) && ! is_dir($path), RuntimeException::class, 'Unable to create temporary directory: '.$path);

        return new self($path);
    }

    public static function removePath(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }

        $entries = scandir($path);

        if ($entries === false) {
            return;
        }

        foreach ($entries as $entry) {
            if (in_array($entry, ['.', '..'], true)) {
                continue;
            }

            $fullPath = $path.'/'.$entry;

            if (is_dir($fullPath)) {
                self::removePath($fullPath);
            } elseif (is_file($fullPath)) {
                unlink($fullPath);
            }
        }

        rmdir($path);
    }

    public function path(): string
    {
        return $this->path;
    }

    public function filePath(string $relativePath): string
    {
        return $this->path.'/'.mb_ltrim($relativePath, '/');
    }

    public function write(string $relativePath, string $contents): string
    {
        $path = $this->filePath($relativePath);
        $directory = dirname($path);

        if (! is_dir($directory)) {
            mkdir($directory, 0o755, true);
        }

        file_put_contents($path, $contents);

        return $path;
    }

    /**
     * @param  array<mixed>  $data
     */
    public function writeJson(string $relativePath, array $data): string
    {
        return $this->write($relativePath, json_encode($data, JSON_THROW_ON_ERROR));
    }

    public function remove(): void
    {
        if ($this->removed) {
            return;
        }

        self::removePath($this->path);
        $this->removed = true;
    }
}
