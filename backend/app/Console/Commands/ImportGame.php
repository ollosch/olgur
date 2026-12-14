<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\PublishModuleVersion;
use App\Data\SystemConfig;
use App\Enums\DraftChangeClassification;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Services\ImportCounter;
use App\Services\ModuleDataImporter;
use App\Services\RuleNumberIntegrity;
use DomainException;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

#[Description('Import a full game system from a directory containing an index.json manifest')]
#[Signature('import:game
        {path : Path to a game data directory (must contain index.json)}
        {--user=ollo@olgur.de : Email address of a user to make admin of the imported system}
        {--fresh : Delete existing rules and index entries before importing}
        {--fresh-with-versions : Delete existing released versions, snapshots, and pending draft changes before a fresh import}
        {--create-version= : Release every module in the system as a version. Pass a value (e.g. --create-version=1.0) or omit for "0.1"}')]
final class ImportGame extends Command
{
    public function __construct(
        private readonly ModuleDataImporter $importer,
        private readonly PublishModuleVersion $publishModuleVersion,
        private readonly RuleNumberIntegrity $ruleNumberIntegrity,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $rawPath = (string) $this->argument('path');

        // Resolve absolute or relative-to-base-path
        $gameDir = str_starts_with($rawPath, '/')
            ? $rawPath
            : base_path($rawPath);

        if (! is_dir($gameDir)) {
            $this->error('Directory not found: '.$gameDir);

            return self::FAILURE;
        }

        $indexJsonPath = $gameDir.'/index.json';

        if (! file_exists($indexJsonPath)) {
            $this->error('index.json not found in: '.$gameDir);

            return self::FAILURE;
        }

        /** @var array<string, mixed> $manifest */
        $manifest = $this->readJson($indexJsonPath) ?? [];

        $globalRuleNumbers = (bool) ($manifest['global_rule_numbers'] ?? false);

        $freshWithVersions = (bool) $this->option('fresh-with-versions');
        $fresh = (bool) $this->option('fresh') || $freshWithVersions;

        // Determine system slug: index.json slug → fallback to directory basename
        $systemSlug = is_string($manifest['slug'] ?? null) && $manifest['slug'] !== ''
            ? $manifest['slug']
            : basename($gameDir);

        $systemName = is_string($manifest['name'] ?? null) && $manifest['name'] !== ''
            ? $manifest['name']
            : $systemSlug;

        /** @var array<int, array<string, mixed>> $modules */
        $modules = is_array($manifest['modules'] ?? null) ? $manifest['modules'] : [];

        $systemIndexRelPath = is_string($manifest['index'] ?? null) ? $manifest['index'] : '';
        $systemIndexPath = $systemIndexRelPath !== '' ? $gameDir.'/'.$systemIndexRelPath : '';
        $hasSystemIndex = $systemIndexRelPath !== '' && file_exists($systemIndexPath);

        // Count manifest cores from the raw definitions: a core whose rules
        // file is missing still counts towards the duplicate-core guard.
        $manifestCoreCount = 0;

        foreach ($modules as $moduleDef) {
            if (($moduleDef['type'] ?? null) === 'core') {
                $manifestCoreCount++;
            }
        }

        if ($manifestCoreCount > 1) {
            $this->error('index.json declares more than one core module; aborting import.');

            return self::FAILURE;
        }

        $synthesizeCore = $manifestCoreCount === 0;

        try {
            DB::transaction(function () use (
                $systemSlug,
                $systemName,
                $globalRuleNumbers,
                $modules,
                $manifest,
                $gameDir,
                $fresh,
                $freshWithVersions,
                $synthesizeCore,
                $systemIndexRelPath,
                $systemIndexPath,
                $hasSystemIndex,
            ): void {
                // The first statement is a locking read. In REPEATABLE-READ a
                // locking read sees the latest committed row, whereas an
                // ordinary SELECT here would pin an older snapshot before the
                // System lock is acquired.
                $system = System::query()
                    ->where('slug', $systemSlug)
                    ->lockForUpdate()
                    ->first();

                if ($system === null) {
                    $system = System::query()->create([
                        'slug' => $systemSlug,
                        'name' => $systemName,
                        'config' => SystemConfig::fromArray(['global_rule_numbers' => $globalRuleNumbers]),
                    ]);
                }

                // Serialize every Rule-number writer for this System before
                // validating or writing content. Concurrent imports, releases,
                // and draft Rule writes share this row lock.
                $system = $this->ruleNumberIntegrity->lockSystem($system);

                $usesGlobalRuleNumbers = $system->config instanceof SystemConfig
                    && $system->config->globalRuleNumbers;

                $this->line(sprintf('System: %s (%s)', $system->name, $system->slug));

                if ($freshWithVersions) {
                    $moduleIds = $system->modules()->pluck('id')->all();

                    if ($moduleIds !== []) {
                        ModuleVersion::query()->whereIn('module_id', $moduleIds)->delete();
                        ModuleDraftChange::query()->whereIn('module_id', $moduleIds)->delete();
                        Module::query()->whereIn('id', $moduleIds)->update(['draft_revision' => 0]);
                        $this->info('Deleted existing released versions, snapshots, and pending draft changes.');
                    }
                }

                $coreModule = null;

                if ($synthesizeCore) {
                    $coreModule = $system->modules()->where('is_core', true)->first()
                        ?? Module::query()->firstOrCreate(
                            ['system_id' => $system->id, 'slug' => 'core'],
                            ['name' => 'Core'],
                        );

                    $coreModule->is_core = true;
                    $coreModule->sort_order = 0;
                    $coreModule->save();

                    $this->info(sprintf('No core module declared, using core module "%s".', $coreModule->slug));
                } else {
                    // Clear existing core flags so moving the core between modules
                    // cannot transiently violate the one-core unique index.
                    Module::query()
                        ->where('system_id', $system->id)
                        ->where('is_core', true)
                        ->update(['is_core' => false]);
                }

                /** @var array<string, true> $freshIndexCleared */
                $freshIndexCleared = [];
                $skipFreshCoreIndexReplacement = false;

                foreach ($modules as $sortOrder => $moduleDef) {
                    // Determine module slug: module.slug → fallback to module.type
                    $moduleSlug = $this->moduleSlug($moduleDef);

                    $moduleName = is_string($moduleDef['name'] ?? null) && $moduleDef['name'] !== ''
                        ? $moduleDef['name']
                        : $moduleSlug;

                    $isCore = (is_string($moduleDef['type'] ?? null) && $moduleDef['type'] === 'core');

                    // When synthesizing, a manifest module already using the core
                    // slug is treated as the core so it cannot demote the synth core.
                    if ($synthesizeCore && $moduleSlug === 'core') {
                        $isCore = true;
                    }

                    $rulesRelPath = is_string($moduleDef['path'] ?? null) ? $moduleDef['path'] : '';
                    $rulesPath = $gameDir.'/'.$rulesRelPath;
                    $hasRules = $rulesRelPath !== '' && file_exists($rulesPath);

                    $indexRelPath = is_string($moduleDef['index'] ?? null) ? $moduleDef['index'] : '';
                    $indexPath = $gameDir.'/'.$indexRelPath;
                    $hasIndex = $indexRelPath !== '' && file_exists($indexPath);

                    if ($isCore && $fresh && $indexRelPath !== ''
                        && (! $hasIndex || ($systemIndexRelPath !== '' && ! $hasSystemIndex))) {
                        $skipFreshCoreIndexReplacement = true;
                        $this->warn('Preserving existing core index entries because a declared core index source is unavailable.');
                    }

                    if (! $hasRules && ! $hasIndex && ! $isCore) {
                        $this->warn(sprintf('Rules file not found for module "%s", skipping.', $moduleSlug));

                        continue;
                    }

                    /** @var array<int, array<string, mixed>> $rulesData */
                    $rulesData = $hasRules ? ($this->readJson($rulesPath) ?? []) : [];

                    // A synthesized core keeps sort_order 0 so it stays first.
                    $sortOrderValue = $synthesizeCore && ! $isCore ? $sortOrder + 1 : $sortOrder;

                    $module = Module::query()->firstOrCreate(
                        ['system_id' => $system->id, 'slug' => $moduleSlug],
                        [
                            'name' => $moduleName,
                            'is_core' => $isCore,
                            'sort_order' => $sortOrderValue,
                        ]
                    );

                    // Always update mutable fields
                    $module->name = $moduleName;
                    $module->is_core = $isCore;
                    $module->sort_order = max(0, $sortOrderValue);
                    $module->save();

                    if ($isCore && $coreModule === null) {
                        $coreModule = $module;
                    }

                    if ($hasRules) {
                        if ($fresh) {
                            $this->warn(sprintf('Deleting existing rules for module "%s"...', $moduleSlug));
                            Rule::query()->where('module_id', $module->id)->delete();
                        }

                        $this->info(sprintf('Importing rules for module "%s"...', $moduleSlug));
                        $ruleCount = $this->importer->importRules($rulesData, $module->id, null, new ImportCounter());
                        $this->info(sprintf('Imported %d rules.', $ruleCount));
                    } elseif ($isCore) {
                        $this->warn(sprintf('Rules file not found for core module "%s", creating an empty core.', $moduleSlug));
                    } else {
                        $this->info(sprintf('No rules file for module "%s", importing its index only.', $moduleSlug));
                    }

                    if ($isCore && $skipFreshCoreIndexReplacement) {
                        // A declared shared-core index source is unavailable, so
                        // keep the existing core index untouched.
                    } elseif ($indexRelPath !== '') {
                        if (! $hasIndex) {
                            $this->warn(sprintf('Index file not found for module "%s": %s, skipping.', $moduleSlug, $indexPath));
                        } else {
                            $moduleIndexData = $this->readIndexEntries(
                                $indexPath,
                                sprintf('module "%s" index', $moduleSlug),
                            );

                            if ($fresh) {
                                $this->warn(sprintf('Deleting existing index entries for module "%s"...', $moduleSlug));
                                IndexEntry::query()->where('module_id', $module->id)->delete();
                                $freshIndexCleared[$module->id] = true;
                            }

                            $this->info(sprintf('Importing index for module "%s"...', $moduleSlug));
                            $indexCount = $this->importer->importIndexEntries($moduleIndexData, $module->id, null);
                            $this->info(sprintf('Imported %d index entries.', $indexCount));
                        }
                    }
                }

                // Every path through the module loop above guarantees a core exists.
                assert($coreModule instanceof Module);

                // Import system-level index into the core module
                if ($systemIndexRelPath === '') {
                    $this->warn('No index path defined in index.json, skipping index import.');
                } elseif (! $hasSystemIndex) {
                    $this->warn(sprintf('Index file not found: %s, skipping.', $systemIndexPath));
                } elseif ($skipFreshCoreIndexReplacement) {
                    // The existing core index is preserved because another
                    // declared core index source is unavailable.
                } else {
                    $indexData = $this->readIndexEntries($systemIndexPath, 'system index');

                    if ($fresh && ! isset($freshIndexCleared[$coreModule->id])) {
                        $this->warn('Deleting existing index entries for core module...');
                        IndexEntry::query()->where('module_id', $coreModule->id)->delete();
                        $freshIndexCleared[$coreModule->id] = true;
                    }

                    $this->info('Importing system index...');
                    $indexCount = $this->importer->importIndexEntries($indexData, $coreModule->id, null);
                    $this->info(sprintf('Imported %d index entries.', $indexCount));
                }

                // Import vehicles, ordnance, and sop if present in manifest
                $gameDataTypes = [
                    'vehicles' => GameDataType::Vehicle,
                    'ordnance' => GameDataType::Ordnance,
                    'sop' => GameDataType::Sop,
                ];

                foreach ($gameDataTypes as $manifestKey => $gameDataType) {
                    $relPath = is_string($manifest[$manifestKey] ?? null) ? $manifest[$manifestKey] : '';

                    if ($relPath === '') {
                        continue;
                    }

                    $filePath = $gameDir.'/'.$relPath;

                    if (! file_exists($filePath)) {
                        $this->warn(sprintf('%s file not found: %s, skipping.', ucfirst($manifestKey), $filePath));

                        continue;
                    }

                    if ($fresh) {
                        $this->warn(sprintf('Deleting existing %s for core module...', $manifestKey));
                        GameDatum::query()
                            ->where('module_id', $coreModule->id)
                            ->where('type', $gameDataType->value)
                            ->delete();
                    }

                    $rawData = $this->readJson($filePath);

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

                    $this->info(sprintf('Importing %s...', $manifestKey));
                    $count = $this->importer->importGameData($gameDataItems, $coreModule->id, $gameDataType);
                    $this->info(sprintf('Imported %d %s.', $count, $manifestKey));
                }

                // Import tables if present in manifest
                $tablesRelPath = is_string($manifest['tables'] ?? null) ? $manifest['tables'] : '';

                if ($tablesRelPath !== '') {
                    $tablesPath = $gameDir.'/'.$tablesRelPath;

                    if (! file_exists($tablesPath)) {
                        $this->warn(sprintf('Tables file not found: %s, skipping.', $tablesPath));
                    } else {
                        if ($fresh) {
                            $this->warn('Deleting existing tables for core module...');
                            GameDatum::query()
                                ->where('module_id', $coreModule->id)
                                ->where('type', GameDataType::Table->value)
                                ->delete();
                        }

                        /** @var array<int, array<string, mixed>> $tablesData */
                        $tablesData = $this->readJson($tablesPath) ?? [];

                        $this->info('Importing tables...');
                        $count = $this->importer->importTables($tablesData, $coreModule->id);
                        $this->info(sprintf('Imported %d tables.', $count));
                    }
                }

                if ($usesGlobalRuleNumbers) {
                    $this->assertNoGlobalRuleNumberConflicts($system);
                }
            }, 3);
        } catch (DomainException $domainException) {
            $this->error($domainException->getMessage());

            return self::FAILURE;
        }

        $this->info('Import complete.');

        $userEmail = $this->option('user');
        $user = null;

        if (is_string($userEmail) && $userEmail !== '') {
            $user = User::query()->where('email', $userEmail)->first();

            if ($user === null) {
                $this->warn(sprintf('No user found with email "%s", skipping admin assignment.', $userEmail));
            } else {
                $system = System::query()->where('slug', $systemSlug)->firstOrFail();

                /** @var Membership $membership */
                $membership = Membership::query()->firstOrCreate(
                    ['user_id' => $user->id, 'system_id' => $system->id],
                    ['admin' => true, 'config' => []],
                );

                if (! $membership->wasRecentlyCreated) {
                    $membership->admin = true;
                    $membership->save();
                }

                $this->info(sprintf('User "%s" is now admin of system "%s".', $userEmail, $systemSlug));

                // Subscribe the user to every module in the system (editor access)
                // so the frontend shows them as subscribed, matching the behaviour
                // of SystemController::store() which subscribes the creator to the
                // auto-created core module.
                $system->modules()->each(function (Module $module) use ($user): void {
                    Subscription::query()->firstOrCreate(
                        ['user_id' => $user->id, 'module_id' => $module->id],
                        ['editor' => true],
                    );
                });

                $this->info(sprintf('User "%s" subscribed to all modules of system "%s".', $userEmail, $systemSlug));
            }
        }

        if ($this->input->hasParameterOption('--create-version')) {
            if ($user === null) {
                $this->warn('--create-version requires a valid --user to be the release author; skipping version creation.');
            } else {
                $versionString = $this->option('create-version');
                $versionString = is_string($versionString) && $versionString !== ''
                    ? $versionString
                    : '0.1';

                $system = System::query()->where('slug', $systemSlug)->firstOrFail();
                $modules = $system->modules()->get();

                $existingVersions = $modules
                    ->filter(fn (Module $module): bool => $module->versions()
                        ->where('version_string', $versionString)
                        ->exists())
                    ->map(fn (Module $module): string => $module->slug)
                    ->values()
                    ->all();

                if ($existingVersions !== []) {
                    $this->error(sprintf(
                        'Version "%s" already exists for module(s) %s. Choose a different --create-version value.',
                        $versionString,
                        implode(', ', $existingVersions),
                    ));

                    return self::FAILURE;
                }

                foreach ($modules as $module) {
                    // The importer releases the state it just wrote, not a
                    // previously reviewed draft. Carry any pending semantic
                    // changes into the version's notes rather than requiring a
                    // review that cannot happen inside the import command.
                    $releaseNotes = $module->draftChanges()
                        ->whereNull('module_version_id')
                        ->where('classification', DraftChangeClassification::Semantic->value)
                        ->get()
                        ->map(fn (ModuleDraftChange $change): array => [
                            'entity_type' => $change->entity_type,
                            'entity_id' => $change->entity_id,
                            'note' => 'Included in imported release.',
                        ])
                        ->unique(fn (array $note): string => $note['entity_type'].':'.$note['entity_id'])
                        ->values()
                        ->all();

                    $this->publishModuleVersion->execute(
                        $module,
                        $user,
                        $versionString,
                        'Created by Importer',
                        $module->draft_revision,
                        $releaseNotes,
                    );
                    $this->info(sprintf('Released version "%s" for module "%s".', $versionString, $module->slug));
                }
            }
        }

        return self::SUCCESS;
    }

    /**
     * Read a declared Index file, failing the import when it cannot be decoded.
     * A malformed file must not be treated as an intentional empty replacement.
     *
     * @return array<int, array<string, mixed>>
     */
    private function readIndexEntries(string $path, string $label): array
    {
        $data = $this->readJson($path);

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

    /**
     * Verify the actual inserted state before commit so a changed input file
     * cannot bypass the duplicate guard.
     */
    private function assertNoGlobalRuleNumberConflicts(System $system): void
    {
        $conflicts = $this->ruleNumberIntegrity->duplicateNumbersForSystem($system);

        if ($conflicts !== []) {
            throw new DomainException('Global rule number conflict: '.implode(', ', $conflicts));
        }
    }

    /**
     * @param  array<string, mixed>  $moduleDef
     */
    private function moduleSlug(array $moduleDef): string
    {
        return is_string($moduleDef['slug'] ?? null) && $moduleDef['slug'] !== ''
            ? $moduleDef['slug']
            : (is_string($moduleDef['type'] ?? null) ? $moduleDef['type'] : 'module');
    }

    /**
     * Read a JSON file, stripping line and block comments before decoding.
     * Uses a state machine so comment markers inside string values are left untouched.
     */
    private function readJson(string $path): mixed
    {
        $raw = (string) file_get_contents($path);

        // Split into individual bytes so the loop uses no integer indexing,
        // avoiding the mb_str_functions Pint rule while remaining correct for
        // multibyte UTF-8 content (JSON structural characters are all ASCII).
        /** @var list<string> $bytes */
        $bytes = mb_str_split($raw);
        $count = count($bytes);
        $out = '';
        $i = 0;
        $inString = false;

        while ($i < $count) {
            $ch = $bytes[$i];

            if ($inString) {
                if ($ch === '\\' && $i + 1 < $count) {
                    $out .= $ch.$bytes[$i + 1];
                    $i += 2;

                    continue;
                }

                if ($ch === '"') {
                    $inString = false;
                }

                $out .= $ch;
                $i++;

                continue;
            }

            if ($ch === '"') {
                $inString = true;
                $out .= $ch;
                $i++;

                continue;
            }

            if ($ch === '/' && $i + 1 < $count && $bytes[$i + 1] === '/') {
                $i += 2;
                while ($i < $count && $bytes[$i] !== "\n" && $bytes[$i] !== "\r") {
                    $i++;
                }

                continue;
            }

            if ($ch === '/' && $i + 1 < $count && $bytes[$i + 1] === '*') {
                $i += 2;
                while ($i + 1 < $count && ($bytes[$i] !== '*' || $bytes[$i + 1] !== '/')) {
                    $i++;
                }

                $i += 2;

                continue;
            }

            $out .= $ch;
            $i++;
        }

        // Strip trailing commas left behind by commented-out lines, e.g. ["a",\n// "b"\n]
        $out = (string) preg_replace('/,(\s*[}\]])/', '$1', $out);

        return json_decode($out, true);
    }
}
