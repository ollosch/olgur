<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Testing\PendingCommand;

use function Pest\Laravel\artisan;

final readonly class GameImportFixture
{
    private TempDirectory $directory;

    /**
     * @param  array<string, mixed>  $manifest
     * @param  array<string, array<mixed>>  $dataFiles  keyed by relative path
     */
    public function __construct(array $manifest, array $dataFiles = [])
    {
        $this->directory = TempDirectory::create('game_');
        $this->writeManifest($manifest);

        foreach ($dataFiles as $relativePath => $data) {
            $this->writeJson($relativePath, $data);
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $modules
     * @param  array<string, array<mixed>>  $dataFiles  keyed by relative path
     * @param  array<string, mixed>  $manifestOverrides
     */
    public static function create(
        string $name,
        string $slug,
        array $modules,
        array $dataFiles = [],
        array $manifestOverrides = [],
    ): self {
        return new self([
            'name' => $name,
            'slug' => $slug,
            'modules' => $modules,
            ...$manifestOverrides,
        ], $dataFiles);
    }

    /**
     * @param  array<string, array<mixed>>  $dataFiles
     * @param  array<string, mixed>  $moduleOverrides
     * @param  array<string, mixed>  $manifestOverrides
     */
    public static function coreGame(
        string $name,
        string $slug,
        array $dataFiles = [],
        array $moduleOverrides = [],
        array $manifestOverrides = [],
    ): self {
        $module = GameImportFixtures::coreModule($moduleOverrides);

        return self::create(
            $name,
            $slug,
            [$module],
            [
                'rules.json' => GameImportFixtures::simpleRules(),
                'idx.json' => [],
                ...$dataFiles,
            ],
            $manifestOverrides,
        );
    }

    public function path(): string
    {
        return $this->directory->path();
    }

    public function filePath(string $relativePath): string
    {
        return $this->directory->filePath($relativePath);
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    public function writeManifest(array $manifest): void
    {
        $this->directory->writeJson('index.json', $manifest);
    }

    public function writeRaw(string $relativePath, string $contents): void
    {
        $this->directory->write($relativePath, $contents);
    }

    /**
     * @param  array<mixed>  $data
     */
    public function writeJson(string $relativePath, array $data): void
    {
        $this->directory->writeJson($relativePath, $data);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function import(array $options = []): PendingCommand
    {
        return artisan('import:game', ['path' => $this->path(), ...$options]);
    }
}
