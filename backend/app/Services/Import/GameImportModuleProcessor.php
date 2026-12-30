<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Data\GameImportManifest;
use App\Data\GameImportModule;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use DomainException;

final readonly class GameImportModuleProcessor
{
    public function __construct(
        private JsonFileReader $jsonReader,
        private ModuleDataImporter $importer,
    ) {}

    public function process(
        System $system,
        GameImportModule $moduleDef,
        int $sortOrder,
        GameImportManifest $manifest,
        bool $fresh,
        ImportReporter $reporter,
    ): ?Module {
        $gameDir = $manifest->gameDir;
        $moduleSlug = $moduleDef->slug;

        $rulesPath = $gameDir.'/'.$moduleDef->rulesFile;
        $hasRules = $moduleDef->rulesFile !== '' && file_exists($rulesPath);

        $indexPath = $gameDir.'/'.$moduleDef->indexFile;
        $hasIndex = $moduleDef->indexFile !== '' && file_exists($indexPath);

        $hasDeclaredGameData = $moduleDef->tablesFile !== '' || $moduleDef->gameDataFiles !== [];

        if (! $hasRules && ! $hasIndex && ! $hasDeclaredGameData && ! $moduleDef->isCore) {
            $reporter->warn(sprintf('Rules file not found for module "%s", skipping.', $moduleSlug));

            return null;
        }

        /** @var array<int, array<string, mixed>> $rulesData */
        $rulesData = $hasRules ? ($this->jsonReader->read($rulesPath) ?? []) : [];

        // A synthesized core keeps sort_order 0 so it stays first.
        $sortOrderValue = $manifest->synthesizeCore && ! $moduleDef->isCore ? $sortOrder + 1 : $sortOrder;

        $module = Module::query()->firstOrCreate(
            ['system_id' => $system->id, 'slug' => $moduleSlug],
            [
                'name' => $moduleDef->name,
                'is_core' => $moduleDef->isCore,
                'sort_order' => $sortOrderValue,
            ]
        );

        // Always update mutable fields
        $module->name = $moduleDef->name;
        $module->is_core = $moduleDef->isCore;
        $module->sort_order = max(0, $sortOrderValue);
        $module->save();

        if ($hasRules) {
            if ($fresh) {
                $reporter->warn(sprintf('Deleting existing rules for module "%s"...', $moduleSlug));
                Rule::query()->where('module_id', $module->id)->delete();
            }

            $reporter->info(sprintf('Importing rules for module "%s"...', $moduleSlug));
            $ruleCount = $this->importer->importRules($rulesData, $module->id, null, new ImportCounter());
            $reporter->info(sprintf('Imported %d rules.', $ruleCount));
        } elseif ($moduleDef->isCore) {
            $reporter->warn(sprintf('Rules file not found for core module "%s", creating an empty core.', $moduleSlug));
        } else {
            $reporter->info(sprintf('No rules file for module "%s", importing its index only.', $moduleSlug));
        }

        if ($moduleDef->indexFile === '') {
            if ($moduleDef->isCore) {
                $reporter->warn('No index path defined in core module, skipping index import.');
            }
        } elseif (! $hasIndex) {
            $reporter->warn(sprintf('Index file not found for module "%s": %s, skipping.', $moduleSlug, $indexPath));
        } else {
            $moduleIndexData = $this->readIndexEntries(
                $indexPath,
                sprintf('module "%s" index', $moduleSlug),
            );

            if ($fresh) {
                $reporter->warn(sprintf('Deleting existing index entries for module "%s"...', $moduleSlug));
                IndexEntry::query()->where('module_id', $module->id)->delete();
            }

            $reporter->info(sprintf('Importing index for module "%s"...', $moduleSlug));
            $indexCount = $this->importer->importIndexEntries($moduleIndexData, $module->id, null);
            $reporter->info(sprintf('Imported %d index entries.', $indexCount));
        }

        foreach (GameImportModule::GAME_DATA_TYPES as $manifestKey => $gameDataType) {
            $relPath = $moduleDef->gameDataFiles[$manifestKey] ?? '';

            if ($relPath === '') {
                continue;
            }

            $filePath = $gameDir.'/'.$relPath;

            if (! file_exists($filePath)) {
                $reporter->warn(sprintf('%s file not found: %s, skipping.', ucfirst($manifestKey), $filePath));

                continue;
            }

            if ($fresh) {
                $reporter->warn(sprintf('Deleting existing %s for module "%s"...', $manifestKey, $moduleSlug));
                GameDatum::query()
                    ->where('module_id', $module->id)
                    ->where('type', $gameDataType->value)
                    ->delete();
            }

            $rawData = $this->jsonReader->read($filePath);

            // SOP is a single object — wrap it as one record with the known
            // `asop` id/slug and the source title as its display name.
            // All other game data types are arrays of items.
            if ($gameDataType === GameDataType::Sop) {
                /** @var array<string, mixed> $sopObject */
                $sopObject = is_array($rawData) ? $rawData : [];
                $sourceTitle = is_string($sopObject['title'] ?? null) ? mb_trim($sopObject['title']) : '';
                $gameDataItems = [
                    array_merge($sopObject, [
                        'id' => 'asop',
                        'name' => $sourceTitle !== '' ? $sourceTitle : 'Sequence of Play',
                    ]),
                ];
            } else {
                /** @var array<int, array<string, mixed>> $gameDataItems */
                $gameDataItems = is_array($rawData) ? $rawData : [];
            }

            $reporter->info(sprintf('Importing %s for module "%s"...', $manifestKey, $moduleSlug));
            $count = $this->importer->importGameData($gameDataItems, $module->id, $gameDataType);
            $reporter->info(sprintf('Imported %d %s.', $count, $manifestKey));
        }

        $tablesRelPath = $moduleDef->tablesFile;

        if ($tablesRelPath !== '') {
            $tablesPath = $gameDir.'/'.$tablesRelPath;

            if (! file_exists($tablesPath)) {
                $reporter->warn(sprintf('Tables file not found: %s, skipping.', $tablesPath));
            } else {
                if ($fresh) {
                    $reporter->warn(sprintf('Deleting existing tables for module "%s"...', $moduleSlug));
                    GameDatum::query()
                        ->where('module_id', $module->id)
                        ->where('type', GameDataType::Table->value)
                        ->delete();
                }

                /** @var array<int, array<string, mixed>> $tablesData */
                $tablesData = $this->jsonReader->read($tablesPath) ?? [];

                $reporter->info(sprintf('Importing tables for module "%s"...', $moduleSlug));
                $count = $this->importer->importTables($tablesData, $module->id);
                $reporter->info(sprintf('Imported %d tables.', $count));
            }
        }

        return $module;
    }

    /**
     * Read a declared Index file, failing the import when it cannot be decoded.
     * A malformed file must not be treated as an intentional empty replacement.
     *
     * @return array<int, array<string, mixed>>
     */
    private function readIndexEntries(string $path, string $label): array
    {
        $data = $this->jsonReader->read($path);

        if (! is_array($data) || ! array_is_list($data)) {
            throw new DomainException(sprintf(
                'Could not parse %s: %s. Existing content was not changed.',
                $label,
                $path,
            ));
        }

        /** @var array<int, array<string, mixed>> $data */
        return $data;
    }
}
