<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Data\GameImportManifest;
use App\Data\GameImportModule;
use DomainException;

final readonly class GameImportManifestLoader
{
    public function __construct(private JsonFileReader $jsonReader) {}

    public function load(string $rawPath): GameImportManifest
    {
        // Resolve absolute or relative-to-base-path
        $gameDir = str_starts_with($rawPath, '/')
            ? $rawPath
            : base_path($rawPath);

        throw_unless(is_dir($gameDir), DomainException::class, 'Directory not found: '.$gameDir);

        $indexJsonPath = $gameDir.'/index.json';

        throw_unless(file_exists($indexJsonPath), DomainException::class, 'index.json not found in: '.$gameDir);

        /** @var array<string, mixed> $manifest */
        $manifest = $this->jsonReader->read($indexJsonPath) ?? [];

        $globalRuleNumbers = (bool) ($manifest['global_rule_numbers'] ?? false);

        $tocDepth = 0;

        if (array_key_exists('toc_depth', $manifest)) {
            $rawTocDepth = $manifest['toc_depth'];

            throw_if(! is_int($rawTocDepth) || $rawTocDepth < 0, DomainException::class, 'Invalid toc_depth in index.json: expected a non-negative integer.');

            $tocDepth = $rawTocDepth;
        }

        $systemSlug = $manifest['slug'] ?? null;

        throw_if(! is_string($systemSlug) || mb_trim($systemSlug) === '', DomainException::class, 'Invalid index.json: slug must be a non-empty string.');

        $systemName = $manifest['name'] ?? null;

        throw_if(! is_string($systemName) || mb_trim($systemName) === '', DomainException::class, 'Invalid index.json: name must be a non-empty string.');

        /** @var array<int, array<string, mixed>> $rawModules */
        $rawModules = is_array($manifest['modules'] ?? null) ? $manifest['modules'] : [];

        // Count manifest cores from the raw definitions: a core whose rules
        // file is missing still counts towards the duplicate-core guard.
        $manifestCoreCount = 0;
        $manifestCoreSlug = null;

        foreach ($rawModules as $moduleDef) {
            if (($moduleDef['type'] ?? null) === 'core') {
                $manifestCoreCount++;
                $manifestCoreSlug = $this->moduleSlug($moduleDef);
            }
        }

        throw_if($manifestCoreCount > 1, DomainException::class, 'index.json declares more than one core module; aborting import.');

        $synthesizeCore = $manifestCoreCount === 0;

        /** @var list<GameImportModule> $modules */
        $modules = [];

        foreach ($rawModules as $moduleDef) {
            $moduleSlug = $this->moduleSlug($moduleDef);
            $moduleName = $this->moduleName($moduleDef);

            $isCore = is_string($moduleDef['type'] ?? null) && $moduleDef['type'] === 'core';

            // When synthesizing, a manifest module already using the core
            // slug is treated as the core so it cannot demote the synth core.
            if ($synthesizeCore && $moduleSlug === 'core') {
                $isCore = true;
            }

            /** @var array<string, mixed> $nestedData */
            $nestedData = is_array($moduleDef['data'] ?? null) ? $moduleDef['data'] : [];

            /** @var array<string, string> $gameDataFiles */
            $gameDataFiles = [];

            foreach (array_keys(GameImportModule::GAME_DATA_TYPES) as $manifestKey) {
                $file = $moduleDef[$manifestKey] ?? $nestedData[$manifestKey] ?? null;

                if (is_string($file) && $file !== '') {
                    $gameDataFiles[$manifestKey] = $file;
                }
            }

            $modules[] = new GameImportModule(
                slug: $moduleSlug,
                name: $moduleName,
                isCore: $isCore,
                rulesFile: is_string($moduleDef['path'] ?? null) ? $moduleDef['path'] : '',
                indexFile: is_string($moduleDef['index'] ?? null) ? $moduleDef['index'] : '',
                gameDataFiles: $gameDataFiles,
                tablesFile: is_string($moduleDef['tables'] ?? null) ? $moduleDef['tables'] : '',
            );
        }

        return new GameImportManifest(
            gameDir: $gameDir,
            systemSlug: $systemSlug,
            systemName: $systemName,
            globalRuleNumbers: $globalRuleNumbers,
            tocDepth: $tocDepth,
            modules: $modules,
            synthesizeCore: $synthesizeCore,
            manifestCoreSlug: $manifestCoreSlug,
        );
    }

    /**
     * @param  array<string, mixed>  $moduleDef
     */
    private function moduleSlug(array $moduleDef): string
    {
        $slug = $moduleDef['slug'] ?? null;

        throw_if(! is_string($slug) || mb_trim($slug) === '', DomainException::class, 'Invalid module definition: slug must be a non-empty string.');

        return $slug;
    }

    /**
     * @param  array<string, mixed>  $moduleDef
     */
    private function moduleName(array $moduleDef): string
    {
        $name = $moduleDef['name'] ?? null;

        throw_if(! is_string($name) || mb_trim($name) === '', DomainException::class, 'Invalid module definition: name must be a non-empty string.');

        return $name;
    }
}
