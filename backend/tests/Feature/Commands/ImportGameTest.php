<?php

declare(strict_types=1);

use App\Data\GameImportOptions;
use App\Enums\DraftChangeClassification;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\ModuleVersion;
use App\Models\ModuleVersionReleaseNote;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use App\Services\Import\GameImporter;
use App\Services\Import\GameImportManifestLoader;
use App\Services\TableSourceCompiler;
use Tests\Support\ApiUrls;
use Tests\Support\GameImportFixture;
use Tests\Support\GameImportFixtures;
use Tests\Support\RecordingImportReporter;
use Tests\Support\TempDirectory;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\artisan;
use function Pest\Laravel\getJson;

// ---------------------------------------------------------------------------
// Manifest loading and validation
// ---------------------------------------------------------------------------

test('manifest loader defaults toc_depth to 0 when omitted', function (): void {
    $game = new GameImportFixture([
        'name' => 'Default Toc Depth',
        'slug' => 'default-toc-depth',
        'modules' => [],
    ]);

    $manifest = resolve(GameImportManifestLoader::class)->load($game->path());

    expect($manifest->tocDepth)->toBe(0);
});

test('manifest loader reads toc_depth from index.json', function (int $tocDepth): void {
    $game = new GameImportFixture([
        'name' => 'Explicit Toc Depth',
        'slug' => 'explicit-toc-depth',
        'toc_depth' => $tocDepth,
        'modules' => [],
    ]);

    $manifest = resolve(GameImportManifestLoader::class)->load($game->path());

    expect($manifest->tocDepth)->toBe($tocDepth);
})->with([
    'zero' => 0,
    'one' => 1,
]);

test('manifest loader rejects invalid toc_depth values', function (mixed $tocDepth): void {
    $game = new GameImportFixture([
        'name' => 'Invalid Toc Depth',
        'slug' => 'invalid-toc-depth',
        'toc_depth' => $tocDepth,
        'modules' => [],
    ]);

    expect(fn (): mixed => resolve(GameImportManifestLoader::class)->load($game->path()))
        ->toThrow(DomainException::class, 'toc_depth');
})->with([
    'negative' => -1,
    'string' => '1',
    'float' => 1.5,
    'boolean' => true,
    'null' => null,
]);

test('manifest rejects missing or invalid required system and module strings', function (
    string $target,
    string $field,
    mixed $value,
    string $message,
): void {
    if ($target === 'system') {
        $manifest = [
            'name' => 'Some Game',
            'slug' => 'some-game',
            'modules' => [],
        ];

        if ($value === null) {
            unset($manifest[$field]);
        } else {
            $manifest[$field] = $value;
        }

        $game = new GameImportFixture($manifest);
    } else {
        $module = GameImportFixtures::coreModule();

        if ($value === null) {
            unset($module[$field]);
        } else {
            $module[$field] = $value;
        }

        $game = GameImportFixture::create('Some Game', 'some-game', [$module]);
    }

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain($message);
})->with([
    'missing system slug' => ['system', 'slug', null, 'Invalid index.json: slug must be a non-empty string.'],
    'empty system slug' => ['system', 'slug', '', 'Invalid index.json: slug must be a non-empty string.'],
    'non-string system slug' => ['system', 'slug', 123, 'Invalid index.json: slug must be a non-empty string.'],
    'missing system name' => ['system', 'name', null, 'Invalid index.json: name must be a non-empty string.'],
    'empty system name' => ['system', 'name', '', 'Invalid index.json: name must be a non-empty string.'],
    'non-string system name' => ['system', 'name', 123, 'Invalid index.json: name must be a non-empty string.'],
    'missing module slug' => ['module', 'slug', null, 'Invalid module definition: slug must be a non-empty string.'],
    'empty module slug' => ['module', 'slug', '', 'Invalid module definition: slug must be a non-empty string.'],
    'non-string module slug' => ['module', 'slug', 123, 'Invalid module definition: slug must be a non-empty string.'],
    'missing module name' => ['module', 'name', null, 'Invalid module definition: name must be a non-empty string.'],
    'empty module name' => ['module', 'name', '', 'Invalid module definition: name must be a non-empty string.'],
    'non-string module name' => ['module', 'name', 123, 'Invalid module definition: name must be a non-empty string.'],
]);

test('non-existent directory exits with failure', function (): void {
    artisan('import:game', ['path' => '/tmp/does-not-exist-olgur-test'])
        ->assertFailed()
        ->expectsOutputToContain('Directory not found');
});

test('directory exists but has no index.json exits with failure', function (): void {
    $directory = TempDirectory::create('game_noindex_');

    artisan('import:game', ['path' => $directory->path()])
        ->assertFailed()
        ->expectsOutputToContain('index.json not found');
});

test('relative path is resolved relative to Laravel base path', function (): void {
    $directory = TempDirectory::create('tmp_game_test_', base_path());
    $directory->writeJson('index.json', [
        'name' => 'Relative Game',
        'slug' => 'relative-game',
        'modules' => [
            GameImportFixtures::coreModule(),
        ],
    ]);
    $directory->writeJson('rules.json', GameImportFixtures::simpleRules());
    $directory->writeJson('idx.json', []);

    artisan('import:game', ['path' => basename($directory->path())])->assertSuccessful();

    expect(System::query()->where('slug', 'relative-game')->exists())->toBeTrue();
});

// ---------------------------------------------------------------------------
// Core import, config, and module identity
// ---------------------------------------------------------------------------

test('happy path: creates system, modules, rules and index from index.json', function (): void {
    $game = GameImportFixture::create(
        'Advanced Squad Leader',
        'asl',
        [GameImportFixtures::coreModule(['name' => 'Core Rules'])],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => GameImportFixtures::simpleIndex(),
        ],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Import complete.');

    expect(System::query()->where('slug', 'asl')->exists())->toBeTrue()
        ->and(Module::query()->where('slug', 'core')->exists())->toBeTrue()
        ->and(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(2);
});

test('--fresh flag wipes existing rules and index entries before reimporting', function (): void {
    $game = GameImportFixture::create(
        'Test Game',
        'test-game',
        [GameImportFixtures::coreModule()],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => GameImportFixtures::simpleIndex(),
        ],
    );

    $game->import()->assertSuccessful();

    expect(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(2);

    // Second import with --fresh: counts stay the same (not doubled)
    $game->import(['--fresh' => true])->assertSuccessful();

    expect(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(2);
});

test('missing rules file warns and skips that module without aborting', function (): void {
    $game = GameImportFixture::create(
        'Partial Game',
        'partial-game',
        [
            GameImportFixtures::coreModule(),
            GameImportFixtures::module(['path' => 'missing.json']),
        ],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => GameImportFixtures::simpleIndex(),
        ],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    // Core module rules should have been imported; expansion skipped
    expect(Rule::query()->count())->toBe(3)
        ->and(Module::query()->where('slug', 'exp')->exists())->toBeFalse();
});

test('missing index file warns but still imports modules', function (): void {
    $game = GameImportFixture::create(
        'No Index Game',
        'no-index-game',
        [GameImportFixtures::coreModule(['index' => 'missing_idx.json'])],
        ['rules.json' => GameImportFixtures::simpleRules()],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(0);
});

test('import writes manifest toc_depth into system config on create', function (): void {
    $game = GameImportFixture::coreGame(
        'Import Toc Depth',
        'import-toc-depth',
        manifestOverrides: [
            'global_rule_numbers' => true,
            'toc_depth' => 1,
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'import-toc-depth')->firstOrFail();

    expect($system->config?->tocDepth)->toBe(1)
        ->and($system->config?->globalRuleNumbers)->toBeTrue()
        ->and($system->config?->proofreadThreshold)->toBe(3);
});

test('import updates existing system toc_depth while preserving unrelated system config and immutable global_rule_numbers', function (): void {
    System::factory()->create([
        'slug' => 'toc-update',
        'name' => 'Existing System',
        'config' => [
            'global_rule_numbers' => false,
            'toc_depth' => 3,
            'proofread_threshold' => 7,
            'cover_image' => 'https://example.com/existing.png',
            'collapse_examples' => true,
            'show_images' => false,
        ],
    ]);

    $game = GameImportFixture::coreGame(
        'Updated System',
        'toc-update',
        manifestOverrides: [
            'global_rule_numbers' => true,
            'toc_depth' => 1,
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'toc-update')->firstOrFail();

    expect($system->config?->toArray())->toBe([
        'global_rule_numbers' => false,
        'toc_depth' => 1,
        'cover_image' => 'https://example.com/existing.png',
        'proofread_threshold' => 7,
        'collapse_examples' => true,
        'show_images' => false,
    ]);
});

test('import updates existing system with null config using typed defaults', function (): void {
    System::factory()->create([
        'slug' => 'null-config-update',
        'name' => 'Existing System',
        'config' => null,
    ]);

    $game = GameImportFixture::coreGame(
        'Updated System',
        'null-config-update',
        manifestOverrides: [
            'global_rule_numbers' => true,
            'toc_depth' => 1,
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'null-config-update')->firstOrFail();

    expect($system->config?->toArray())->toBe([
        'global_rule_numbers' => false,
        'toc_depth' => 1,
        'cover_image' => null,
        'proofread_threshold' => 3,
        'collapse_examples' => false,
        'show_images' => true,
    ]);
});

test('system config is not overwritten on second import', function (): void {
    $game = GameImportFixture::coreGame(
        'Config Test',
        'config-test',
        manifestOverrides: ['global_rule_numbers' => true],
    );

    $game->import()->assertSuccessful();
    $game->import(['--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'config-test')->firstOrFail();
    expect($system->config?->globalRuleNumbers)->toBeTrue();
});

test('is_core is set correctly for core and expansion modules', function (): void {
    $game = GameImportFixture::create(
        'Multi Module',
        'multi-module',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'exp.json' => [GameImportFixtures::rule('X1', ['title' => 'X Section'])],
            'idx.json' => [],
        ],
    );

    $game->import()->assertSuccessful();

    $core = Module::query()->where('slug', 'core')->firstOrFail();
    $exp = Module::query()->where('slug', 'exp')->firstOrFail();

    expect($core->is_core)->toBeTrue()
        ->and($exp->is_core)->toBeFalse();
});

test('reimporting with a renamed core slug updates the existing core module in place', function (): void {
    $game = GameImportFixture::create(
        'Renamed Core Game',
        'renamed-core-game',
        [GameImportFixtures::coreModule(['name' => 'Series Rules'])],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => GameImportFixtures::simpleIndex(),
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'renamed-core-game')->firstOrFail();
    $originalCoreId = $system->coreModule()?->id;

    $game->writeManifest([
        'name' => 'Renamed Core Game',
        'slug' => 'renamed-core-game',
        'modules' => [
            GameImportFixtures::coreModule(['name' => 'Series Rules', 'slug' => 'bcs']),
        ],
    ]);

    $game->import(['--fresh' => true])->assertSuccessful();

    $core = $system->coreModule();

    expect($core?->id)->toBe($originalCoreId)
        ->and($core?->slug)->toBe('bcs')
        ->and(Module::query()->whereBelongsTo($system)->count())->toBe(1)
        ->and(Module::query()->whereBelongsTo($system)->where('slug', 'core')->exists())->toBeFalse()
        ->and(Rule::query()->where('module_id', $originalCoreId)->count())->toBe(3)
        ->and(IndexEntry::query()->where('module_id', $originalCoreId)->count())->toBe(2);
});

test('a declared core takes over an existing module slug instead of renaming the old core', function (): void {
    $game = GameImportFixture::create(
        'Core Slug Conflict Game',
        'core-slug-conflict-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json', 'index' => null]),
            GameImportFixtures::module(['name' => 'Bcs', 'slug' => 'bcs', 'path' => 'bcs.json']),
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'bcs.json' => GameImportFixtures::simpleRules(),
        ],
    );

    $game->import()->assertSuccessful();

    $game->writeManifest([
        'name' => 'Core Slug Conflict Game',
        'slug' => 'core-slug-conflict-game',
        'modules' => [
            ['type' => 'core', 'name' => 'Bcs', 'slug' => 'bcs', 'path' => 'bcs.json'],
        ],
    ]);

    $game->import(['--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'core-slug-conflict-game')->firstOrFail();
    $oldCore = Module::query()->whereBelongsTo($system)->where('slug', 'core')->firstOrFail();

    expect($system->coreModule()?->slug)->toBe('bcs')
        ->and($oldCore->is_core)->toBeFalse()
        ->and(Module::query()->whereBelongsTo($system)->count())->toBe(2);
});

test('manifest with no index key skips index import with warning', function (): void {
    $game = GameImportFixture::create(
        'No Index Key Game',
        'no-index-key',
        [GameImportFixtures::coreModule(['index' => null])],
        ['rules.json' => GameImportFixtures::simpleRules()],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('skipping index import');

    expect(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(0);
});

// ---------------------------------------------------------------------------
// Index import
// ---------------------------------------------------------------------------

test('index entries with references are stored as see_also in relations', function (): void {
    $game = GameImportFixture::coreGame(
        'Refs Game',
        'refs-game',
        [
            'rules.json' => [GameImportFixtures::rule('1', ['title' => 'R'])],
            'idx.json' => [
                GameImportFixtures::indexEntry('APCR', [
                    'definition' => 'A round',
                    'links' => ['C.8.1'],
                    'references' => ['AP', 'APDS'],
                ]),
            ],
        ],
    );

    $game->import()->assertSuccessful();

    $entry = IndexEntry::query()->where('term', 'APCR')->firstOrFail();
    expect($entry->relations['see_also'])->toBe(['AP', 'APDS'])
        ->and($entry->relations['rule_refs'])->toBe(['C.8.1']);
});

test('index entries with nested children import correctly with parent_id', function (): void {
    $game = GameImportFixture::coreGame(
        'Nested Index Game',
        'nested-idx-game',
        [
            'rules.json' => [GameImportFixtures::rule('1', ['title' => 'R'])],
            'idx.json' => [
                GameImportFixtures::indexEntry('Parent Term', [
                    'definition' => null,
                    'children' => [
                        GameImportFixtures::indexEntry('Child Term', ['definition' => 'Child def']),
                    ],
                ]),
            ],
        ],
    );

    $game->import()->assertSuccessful();

    expect(IndexEntry::query()->count())->toBe(2);
    $parent = IndexEntry::query()->where('term', 'Parent Term')->firstOrFail();
    $child = IndexEntry::query()->where('term', 'Child Term')->firstOrFail();
    expect($child->parent_id)->toBe($parent->id);
});

test('module-level index entries import into their declared module and keep their scope on reimport', function (): void {
    $game = GameImportFixture::create(
        'Module Index Game',
        'module-index-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(['name' => 'Arracourt', 'slug' => 'arracourt', 'index' => 'exp_idx.json']),
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'idx.json' => GameImportFixtures::simpleIndex(),
            'exp_idx.json' => [
                GameImportFixtures::indexEntry('Arracourt', [
                    'definition' => 'A battle in Lorraine.',
                    'links' => ['E.1'],
                    'references' => ['Alpha'],
                    'children' => [
                        GameImportFixtures::indexEntry('Arracourt Child', ['definition' => 'Nested entry.']),
                    ],
                ]),
            ],
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->count())->toBe(2)
        ->and(IndexEntry::query()->where('module_id', $arracourt->id)->count())->toBe(2);

    $entry = IndexEntry::query()->where('term', 'Arracourt')->firstOrFail();
    expect($entry->module_id)->toBe($arracourt->id)
        ->and($entry->relations['rule_refs'])->toBe(['E.1'])
        ->and($entry->relations['see_also'])->toBe(['Alpha']);

    $child = IndexEntry::query()->where('term', 'Arracourt Child')->firstOrFail();
    expect($child->module_id)->toBe($arracourt->id)
        ->and($child->parent_id)->toBe($entry->id);

    // A fresh reimport replaces both modules' entries without losing scope.
    $game->import(['--fresh' => true])->assertSuccessful();

    expect(IndexEntry::query()->where('module_id', $core->id)->count())->toBe(2)
        ->and(IndexEntry::query()->where('module_id', $arracourt->id)->count())->toBe(2)
        ->and(IndexEntry::query()->where('term', 'Arracourt')->firstOrFail()->module_id)->toBe($arracourt->id);
});

test('a module that declares only an index is created and indexed without rules', function (): void {
    $game = GameImportFixture::create(
        'Index Only Game',
        'index-only-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            ['type' => 'module', 'name' => 'Setting Book', 'slug' => 'setting', 'index' => 'setting_idx.json'],
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Rule'])],
            'idx.json' => [],
            'setting_idx.json' => [
                GameImportFixtures::indexEntry('Setting Term', ['definition' => 'Only in the setting.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'index-only-game')->firstOrFail();
    $setting = Module::query()->where('system_id', $system->id)->where('slug', 'setting')->firstOrFail();

    expect(Rule::query()->where('module_id', $setting->id)->count())->toBe(0)
        ->and(IndexEntry::query()->where('module_id', $setting->id)->where('term', 'Setting Term')->exists())->toBeTrue();
});

test('a declared module index that is missing warns and still imports its rules', function (): void {
    $game = GameImportFixture::create(
        'Missing Module Index Game',
        'missing-module-index-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json', 'index' => null]),
            GameImportFixtures::module(['index' => 'missing_exp_idx.json']),
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
        ],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Index file not found for module "exp"');

    $system = System::query()->where('slug', 'missing-module-index-game')->firstOrFail();
    $exp = Module::query()->where('system_id', $system->id)->where('slug', 'exp')->firstOrFail();

    expect(Rule::query()->where('module_id', $exp->id)->count())->toBe(1)
        ->and(IndexEntry::query()->where('module_id', $exp->id)->count())->toBe(0);
});

test('a core module index imports across a fresh reimport', function (): void {
    $game = GameImportFixture::create(
        'Core Module Index Game',
        'core-module-index-game',
        [GameImportFixtures::coreModule(['path' => 'core.json', 'index' => 'core_idx.json'])],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'core_idx.json' => [
                GameImportFixtures::indexEntry('Module Index Term', ['definition' => 'From the Core module.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();
    $game->import(['--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'core-module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);
});

test('a malformed module index fails a fresh reimport and preserves prior content', function (): void {
    $game = GameImportFixture::create(
        'Malformed Module Index Game',
        'malformed-module-index-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(['index' => 'exp_idx.json']),
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'idx.json' => [],
            'exp_idx.json' => [
                GameImportFixtures::indexEntry('Expansion Term', ['definition' => 'Prior entry.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();
    $exp = Module::query()->where('slug', 'exp')->firstOrFail();
    $priorEntry = IndexEntry::query()->where('module_id', $exp->id)->where('term', 'Expansion Term')->firstOrFail();

    $game->writeRaw('exp_idx.json', '{"term": "broken"');

    $game->import(['--fresh' => true])
        ->assertFailed()
        ->expectsOutputToContain('Could not parse');

    expect(IndexEntry::query()->where('module_id', $exp->id)->where('term', 'Expansion Term')->first()?->id)
        ->toBe($priorEntry->id);
    expect(Rule::query()->where('module_id', $exp->id)->where('number', 'E.1')->exists())->toBeTrue();
});

test('a valid empty module index deliberately clears that module on a fresh reimport', function (): void {
    $game = GameImportFixture::create(
        'Empty Module Index Game',
        'empty-module-index-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(['index' => 'exp_idx.json']),
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'idx.json' => [
                GameImportFixtures::indexEntry('Core Term', ['definition' => 'Core entry.']),
            ],
            'exp_idx.json' => [
                GameImportFixtures::indexEntry('Expansion Term', ['definition' => 'Prior entry.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();
    $game->writeRaw('exp_idx.json', '[]');

    $game->import(['--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'empty-module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $exp = Module::query()->where('system_id', $system->id)->where('slug', 'exp')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $exp->id)->count())->toBe(0)
        ->and(IndexEntry::query()->where('module_id', $core->id)->where('term', 'Core Term')->exists())->toBeTrue();
});

test('a fresh reimport preserves the core index when its declared file is missing', function (): void {
    $game = GameImportFixture::create(
        'Missing Core Index Game',
        'missing-core-index-game',
        [GameImportFixtures::coreModule(['path' => 'core.json', 'index' => 'core_idx.json'])],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'core_idx.json' => [
                GameImportFixtures::indexEntry('Module Index Term', ['definition' => 'From the Core module.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();
    unlink($game->filePath('core_idx.json'));

    $game->import(['--fresh' => true])
        ->assertSuccessful()
        ->expectsOutputToContain('Index file not found for module "core"');

    $system = System::query()->where('slug', 'missing-core-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);
});

test('a malformed core index fails a fresh reimport and preserves prior content', function (): void {
    $game = GameImportFixture::create(
        'Malformed Core Index Game',
        'malformed-core-index-game',
        [GameImportFixtures::coreModule(['path' => 'core.json', 'index' => 'core_idx.json'])],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'core_idx.json' => [
                GameImportFixtures::indexEntry('Module Index Term', ['definition' => 'From the Core module.']),
            ],
        ],
    );

    $game->import()->assertSuccessful();
    $game->writeRaw('core_idx.json', 'not valid json');

    $game->import(['--fresh' => true])
        ->assertFailed()
        ->expectsOutputToContain('Could not parse');

    $system = System::query()->where('slug', 'malformed-core-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);
});

// ---------------------------------------------------------------------------
// JSON parsing and callable import
// ---------------------------------------------------------------------------

test('json files with escaped characters in strings are parsed correctly', function (): void {
    $game = GameImportFixture::coreGame(
        'Escape Game',
        'escape-game',
        [
            'rules.json' => [
                GameImportFixtures::rule('1', [
                    'title' => 'Rule with \"quotes\"',
                    'content' => "Line 1\nLine 2",
                ]),
            ],
        ],
    );

    $game->import()->assertSuccessful();

    expect(Rule::query()->count())->toBe(1);
});

test('json files with line and block comments are parsed correctly', function (): void {
    $directory = TempDirectory::create('game_comments_');
    $directory->write('index.json', '{
        /* game manifest */
        "name": "Comment Game",
        "slug": "comment-game",
        "modules": [
            // core module
            {"type": "core", "name": "Core", "slug": "core", "path": "rules.json", "index": "idx.json"}
        ]
    }');
    $directory->write('rules.json', '[
        // first rule
        {"number": "1", "title": "Rule One", "content": null, "children": []}
    ]');
    $directory->write('idx.json', '[
        /* entry */ {"term": "Alpha", "definition": "First", "children": []}
    ]');

    artisan('import:game', ['path' => $directory->path()])->assertSuccessful();

    expect(Rule::query()->count())->toBe(1)
        ->and(IndexEntry::query()->where('term', 'Alpha')->exists())->toBeTrue();
});

test('json files with line comments, block comments, and trailing commas import', function (): void {
    $directory = TempDirectory::create('game_trailing_commas_');
    $directory->write('index.json', '{
        // system manifest
        "name": "Trailing Comma Game",
        "slug": "trailing-comma-game",
        /* modules */
        "modules": [
            {
                "type": "core",
                "name": "Core",
                "slug": "core",
                "path": "rules.json",
                "index": "idx.json",
            },
        ],
    }');
    $directory->write('rules.json', '[
        // first rule
        {
            "number": "1",
            "title": "Rule with // slashes and /* markers */",
            "content": "See http://example.com/a",
            "children": [],
        },
    ]');
    $directory->write('idx.json', '[
        /* entry */ {"term": "Alpha", "definition": "First", "children": [],},
    ]');

    artisan('import:game', ['path' => $directory->path()])->assertSuccessful();

    $rule = Rule::query()->firstOrFail();
    expect($rule->title)->toBe('Rule with // slashes and /* markers */')
        ->and($rule->content)->toBe('See http://example.com/a')
        ->and(IndexEntry::query()->where('term', 'Alpha')->exists())->toBeTrue();
});

test('import orchestration is callable without console argument handling', function (): void {
    $game = GameImportFixture::create(
        'Callable Game',
        'callable-game',
        [GameImportFixtures::coreModule()],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => GameImportFixtures::simpleIndex(),
        ],
    );

    $reporter = new RecordingImportReporter();

    $success = resolve(GameImporter::class)->execute($game->path(), new GameImportOptions(), $reporter);

    expect($success)->toBeTrue()
        ->and($reporter->messages)->toContain('Import complete.')
        ->and(System::query()->where('slug', 'callable-game')->exists())->toBeTrue()
        ->and(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(2);
});

test('callable import reports manifest failures without console argument handling', function (): void {
    $reporter = new RecordingImportReporter();

    $success = resolve(GameImporter::class)->execute('/tmp/does-not-exist-olgur-callable', new GameImportOptions(), $reporter);

    expect($success)->toBeFalse()
        ->and($reporter->messages)->toHaveCount(1)
        ->and($reporter->messages[0])->toContain('Directory not found');
});

// ---------------------------------------------------------------------------
// Core synthesis and global rule number validation
// ---------------------------------------------------------------------------

test('manifest with no core synthesizes an empty core', function (): void {
    $game = GameImportFixture::create(
        'No Core Game',
        'no-core-game',
        [GameImportFixtures::module(['name' => 'Expansion Only', 'path' => 'rules.json'])],
        ['rules.json' => GameImportFixtures::simpleRules()],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('No core module declared');

    $system = System::query()->where('slug', 'no-core-game')->firstOrFail();
    $core = $system->coreModule();

    expect($core)->not->toBeNull()
        ->and($core?->slug)->toBe('core')
        ->and($core?->name)->toBe('Core')
        ->and($core?->is_core)->toBeTrue()
        ->and($core?->sort_order)->toBe(0)
        ->and($core?->rules()->count())->toBe(0)
        ->and($system->modules()->where('is_core', true)->count())->toBe(1);

    $expansion = Module::query()->where('system_id', $system->id)->where('slug', 'exp')->firstOrFail();

    expect($expansion->is_core)->toBeFalse()
        ->and($expansion->sort_order)->toBe(1)
        ->and($expansion->rules()->count())->toBe(3);
});

test('manifest with no core but a module slugged core uses it as the core', function (): void {
    $game = GameImportFixture::create(
        'Slugged Core Game',
        'slugged-core-game',
        [GameImportFixtures::coreModule(['type' => 'module', 'name' => 'Manifest Core'])],
        ['rules.json' => GameImportFixtures::simpleRules(), 'idx.json' => []],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'slugged-core-game')->firstOrFail();

    expect($system->modules()->where('is_core', true)->count())->toBe(1)
        ->and($system->coreModule()?->name)->toBe('Manifest Core')
        ->and($system->coreModule()?->sort_order)->toBe(0)
        ->and(Rule::query()->where('module_id', $system->coreModule()?->id)->count())->toBe(3);
});

test('a declared core with a missing rules file is created empty', function (): void {
    $game = GameImportFixture::create(
        'Empty Declared Core Game',
        'empty-declared-core-game',
        [GameImportFixtures::coreModule(['path' => 'missing.json'])],
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('creating an empty core');

    $system = System::query()->where('slug', 'empty-declared-core-game')->firstOrFail();

    expect($system->modules()->where('is_core', true)->count())->toBe(1)
        ->and($system->coreModule()?->rules()->count())->toBe(0)
        ->and(IndexEntry::query()->where('module_id', $system->coreModule()?->id)->count())->toBe(2);
});

test('manifest with duplicate cores fails without partial writes', function (): void {
    $game = GameImportFixture::create(
        'Duplicate Core Game',
        'duplicate-core-game',
        [
            GameImportFixtures::coreModule(['name' => 'Core One']),
            GameImportFixtures::coreModule(['name' => 'Core Two', 'slug' => 'core-two', 'path' => 'missing.json']),
        ],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => [],
        ],
    );

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('more than one core');

    expect(System::query()->count())->toBe(0)
        ->and(Module::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);
});

test('global rule numbers reject cross-module duplicates without partial writes', function (): void {
    $game = GameImportFixture::create(
        'Global Duplicate Game',
        'global-duplicate-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('A.1');

    expect(System::query()->count())->toBe(0)
        ->and(Module::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);
});

test('global duplicate validation still runs when no index path is defined', function (): void {
    $game = GameImportFixture::create(
        'No Index Duplicate Game',
        'no-index-duplicate-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json', 'index' => null]),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion'])],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import()->assertFailed();

    expect(System::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);
});

test('global duplicate validation still runs when the index file is missing and preserves prior data', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'missing-index-duplicate-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $game = GameImportFixture::create(
        'Missing Index Duplicate Game',
        'missing-index-duplicate-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json', 'index' => 'missing_idx.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core New'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion New'])],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import(['--fresh' => true])->assertFailed();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['A.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['B.1']);
});

test('global import validation skips module definitions without a readable rules file', function (): void {
    $game = GameImportFixture::create(
        'Global Skipped Files Game',
        'global-skipped-files-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            ['type' => 'module', 'name' => 'No Path', 'slug' => 'no-path'],
            ['type' => 'module', 'name' => 'Missing', 'slug' => 'missing', 'path' => 'missing.json'],
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import()->assertSuccessful();

    expect(Rule::query()->count())->toBe(3);
});

test('global rule number conflicts follow the database collation for case variants', function (): void {
    $game = GameImportFixture::create(
        'Global Case Game',
        'global-case-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('a.1', ['title' => 'Expansion'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('Global rule number conflict');

    expect(Rule::query()->count())->toBe(0);
});

test('local rule numbers allow cross-module duplicates on import', function (): void {
    $game = GameImportFixture::create(
        'Local Duplicate Game',
        'local-duplicate-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('1.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('1.1', ['title' => 'Expansion'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => false],
    );

    $game->import()->assertSuccessful();

    expect(Rule::query()->where('number', '1.1')->count())->toBe(2);
});

test('an existing system config overrides the manifest for global number checks', function (): void {
    System::factory()->withGlobalRuleNumbers()->create(['slug' => 'existing-global-game']);

    $game = GameImportFixture::create(
        'Existing Global Game',
        'existing-global-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => false],
    );

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('A.1');
});

test('an existing local-number config allows duplicates even when the manifest says global', function (): void {
    System::factory()->withoutGlobalRuleNumbers()->create(['slug' => 'existing-local-game']);

    $game = GameImportFixture::create(
        'Existing Local Game',
        'existing-local-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('1.1', ['title' => 'Core'])],
            'exp.json' => [GameImportFixtures::rule('1.1', ['title' => 'Expansion'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import()->assertSuccessful();

    expect(Rule::query()->where('number', '1.1')->count())->toBe(2);
});

test('a failed global duplicate import preserves prior system data', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'preserve-global-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $game = GameImportFixture::create(
        'Preserve Global Game',
        'preserve-global-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A.1', ['title' => 'Core New'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion New'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import(['--fresh' => true])->assertFailed();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['A.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['B.1']);
});

test('a fresh reimport validates numbers against the final replacement state', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'swap-global-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $game = GameImportFixture::create(
        'Swap Global Game',
        'swap-global-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => [GameImportFixtures::rule('B.1', ['title' => 'Core Swapped'])],
            'exp.json' => [GameImportFixtures::rule('A.1', ['title' => 'Expansion Swapped'])],
            'idx.json' => [],
        ],
        ['global_rule_numbers' => true],
    );

    $game->import(['--fresh' => true])->assertSuccessful();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['B.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['A.1']);
});

test('global_rule_numbers key in manifest is used for system config', function (): void {
    $game = GameImportFixture::coreGame(
        'Structure Override Game',
        'structure-override',
        manifestOverrides: ['global_rule_numbers' => false],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'structure-override')->firstOrFail();
    expect($system->config?->globalRuleNumbers)->toBeFalse();
});

// ---------------------------------------------------------------------------
// --user option
// ---------------------------------------------------------------------------

test('--user option makes the user an admin of the imported system', function (): void {
    $user = User::factory()->create(['email' => 'admin@example.com']);
    $game = GameImportFixture::coreGame('User Admin Game', 'user-admin-game');

    $game->import(['--user' => 'admin@example.com'])
        ->assertSuccessful()
        ->expectsOutputToContain('admin of system');

    $system = System::query()->where('slug', 'user-admin-game')->firstOrFail();
    $membership = Membership::query()
        ->where('user_id', $user->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership)->not->toBeNull()
        ->and($membership->admin)->toBeTrue();
});

test('--user option promotes existing membership to admin', function (): void {
    $user = User::factory()->create(['email' => 'existing@example.com']);
    $game = GameImportFixture::coreGame('Promote Admin Game', 'promote-admin-game');

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'promote-admin-game')->firstOrFail();

    Membership::factory()->create(['user_id' => $user->id, 'system_id' => $system->id, 'admin' => false]);

    $game->import(['--user' => 'existing@example.com', '--fresh' => true])->assertSuccessful();

    $membership = Membership::query()
        ->where('user_id', $user->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership->admin)->toBeTrue();
});

test('--user option warns when user email is not found', function (): void {
    $game = GameImportFixture::coreGame('Unknown User Game', 'unknown-user-game');

    $game->import(['--user' => 'nobody@example.com'])
        ->assertSuccessful()
        ->expectsOutputToContain('No user found with email');
});

test('--user option subscribes user to all modules with editor access', function (): void {
    $user = User::factory()->create(['email' => 'subscriber@example.com']);
    $game = GameImportFixture::create(
        'Subscribe Game',
        'subscribe-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(),
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'exp.json' => [GameImportFixtures::rule('X1', ['title' => 'X Section'])],
            'idx.json' => [],
        ],
    );

    $game->import(['--user' => 'subscriber@example.com'])->assertSuccessful();

    $system = System::query()->where('slug', 'subscribe-game')->firstOrFail();

    $system->modules()->each(function (Module $module) use ($user): void {
        $subscription = Subscription::query()
            ->where('user_id', $user->id)
            ->where('module_id', $module->id)
            ->first();

        expect($subscription)->not->toBeNull()
            ->and($subscription->editor)->toBeTrue();
    });
});

test('--user option subscribes the user to core as editor even when core is not first', function (): void {
    $user = User::factory()->create(['email' => 'core-order@example.com']);
    $game = GameImportFixture::create(
        'Core Order Game',
        'core-order-game',
        [
            GameImportFixtures::module(),
            GameImportFixtures::coreModule(['path' => 'core.json']),
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'exp.json' => [GameImportFixtures::rule('X1', ['title' => 'X Section'])],
            'idx.json' => [],
        ],
    );

    $game->import(['--user' => 'core-order@example.com'])->assertSuccessful();

    $system = System::query()->where('slug', 'core-order-game')->firstOrFail();
    $core = $system->modules()->where('is_core', true)->firstOrFail();
    $expansion = $system->modules()->where('slug', 'exp')->firstOrFail();

    foreach ([$core, $expansion] as $module) {
        $subscription = Subscription::query()
            ->where('user_id', $user->id)
            ->where('module_id', $module->id)
            ->first();

        expect($subscription)->not->toBeNull()
            ->and($subscription->editor)->toBeTrue();
    }
});

// ---------------------------------------------------------------------------
// Vehicle, ordnance, formation, SOP, and table import
// ---------------------------------------------------------------------------

test('vehicles on the core module are imported', function (): void {
    $vehicles = [
        GameImportFixtures::vehicle('2001'),
        GameImportFixtures::vehicle('2002', ['name' => 'PzKpfw IIA']),
    ];
    $game = GameImportFixture::coreGame(
        'Vehicle Game',
        'vehicle-game',
        ['vehicles.json' => $vehicles],
        ['vehicles' => 'vehicles.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 2 vehicles');

    expect(GameDatum::query()->where('type', 'vehicle')->count())->toBe(2)
        ->and(GameDatum::query()->where('slug', 'vehicle-2001')->exists())->toBeTrue()
        ->and(GameDatum::query()->where('slug', 'vehicle-2002')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'vehicle-2001')->firstOrFail();
    expect($datum->name)->toBe('PzKpfw IB');
});

test('ordnance on the core module is imported', function (): void {
    $game = GameImportFixture::coreGame(
        'Ordnance Game',
        'ordnance-game',
        ['ordnance.json' => [GameImportFixtures::ordnance()]],
        ['ordnance' => 'ordnance.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 ordnance');

    expect(GameDatum::query()->where('type', 'ordnance')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'ordnance-1001')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'ordnance-1001')->firstOrFail();
    expect($datum->name)->toBe('5cm leGrW 36');
});

test('--fresh flag deletes and reimports game data', function (
    string $type,
    string $manifestKey,
    string $fileName,
    array $payload,
    string $slug,
): void {
    $game = GameImportFixture::coreGame(
        'Fresh Game Data',
        'fresh-game-data',
        [$fileName => $payload],
        [$manifestKey => $fileName],
    );

    $game->import()->assertSuccessful();
    expect(GameDatum::query()->where('type', $type)->count())->toBe(1);

    // Second import with --fresh: count stays 1 (deleted then reimported)
    $game->import(['--fresh' => true])->assertSuccessful();
    expect(GameDatum::query()->where('type', $type)->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', $slug)->exists())->toBeTrue();
})->with([
    'vehicles' => ['vehicle', 'vehicles', 'vehicles.json', [GameImportFixtures::vehicle()], 'vehicle-2001'],
    'ordnance' => ['ordnance', 'ordnance', 'ordnance.json', [GameImportFixtures::ordnance()], 'ordnance-1001'],
    'sop' => ['sop', 'sop', 'sop.json', [...GameImportFixtures::portableSop(), 'title' => 'Fresh Sequence of Play'], 'sop-asop'],
    'tables' => ['table', 'tables', 'tables.json', [GameImportFixtures::table()], 'ift'],
]);

test('missing game data file warns and continues without aborting', function (
    string $type,
    string $manifestKey,
    string $missingFile,
): void {
    $game = GameImportFixture::coreGame(
        'Missing Data Game',
        'missing-data-game',
        moduleOverrides: [$manifestKey => $missingFile],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', $type)->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(3);
})->with([
    'vehicles' => ['vehicle', 'vehicles', 'nonexistent_vehicles.json'],
    'ordnance' => ['ordnance', 'ordnance', 'nonexistent_ordnance.json'],
    'tables' => ['table', 'tables', 'nonexistent.json'],
]);

test('formations on a module are imported as normalized formation game data', function (): void {
    $roster = GameImportFixtures::portableFormationRoster();
    $game = GameImportFixture::create(
        'Formation Game',
        'formation-game',
        [
            GameImportFixtures::coreModule(['name' => 'Series Rules', 'slug' => 'bcs', 'path' => 'core.json', 'index' => null]),
            [
                'type' => 'module',
                'name' => 'Arracourt',
                'slug' => 'arracourt',
                'data' => [
                    'formations' => 'arracourt_formations.json',
                ],
            ],
        ],
        [
            'core.json' => GameImportFixtures::simpleRules(),
            'arracourt_formations.json' => $roster,
        ],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 formations');

    $system = System::query()->where('slug', 'formation-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();
    $datum = GameDatum::query()
        ->whereBelongsTo($module)
        ->where('type', 'formation')
        ->where('slug', 'formation-arracourt')
        ->firstOrFail();

    expect($datum->name)->toBe('Arracourt')
        ->and($datum->content)->toBe($roster[0])
        ->and(GameDatum::query()->where('type', 'formation')->count())->toBe(1);
});

test('formation import does not change other game data types', function (): void {
    $roster = GameImportFixtures::portableFormationRoster();
    $game = GameImportFixture::create(
        'Formation Coexist Game',
        'formation-coexist-game',
        [
            GameImportFixtures::coreModule([
                'formations' => 'formations.json',
                'vehicles' => 'vehicles.json',
                'ordnance' => 'ordnance.json',
                'sop' => 'sop.json',
                'tables' => 'tables.json',
            ]),
        ],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => [],
            'formations.json' => $roster,
            'vehicles.json' => [GameImportFixtures::vehicle()],
            'ordnance.json' => [GameImportFixtures::ordnance()],
            'sop.json' => ['title' => 'Portable Sequence of Play', 'phases' => []],
            'tables.json' => [GameImportFixtures::table()],
        ],
    );

    $game->import()->assertSuccessful();

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1)
        ->and(GameDatum::query()->where('type', 'vehicle')->where('slug', 'vehicle-2001')->exists())->toBeTrue()
        ->and(GameDatum::query()->where('type', 'ordnance')->where('slug', 'ordnance-1001')->exists())->toBeTrue()
        ->and(GameDatum::query()->where('type', 'sop')->where('slug', 'sop-asop')->firstOrFail()->name)->toBe('Portable Sequence of Play')
        ->and(GameDatum::query()->where('type', 'table')->where('slug', 'ift')->exists())->toBeTrue();
});

test('--fresh flag deletes and reimports formations', function (): void {
    $roster = GameImportFixtures::portableFormationRoster();
    $game = GameImportFixture::coreGame(
        'Fresh Formations Game',
        'fresh-formations-game',
        ['formations.json' => $roster],
        ['formations' => 'formations.json', 'index' => null],
    );

    $game->import()->assertSuccessful();
    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1);

    $updated = $roster;
    $updated[0]['name'] = 'Arracourt Revised';
    $game->writeJson('formations.json', $updated);

    $game->import(['--fresh' => true])->assertSuccessful();

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'formation-arracourt')->firstOrFail()->name)->toBe('Arracourt Revised');
});

test('missing formations file warns and continues without aborting unrelated content', function (): void {
    $game = GameImportFixture::coreGame(
        'Missing Formations Game',
        'missing-formations-game',
        ['vehicles.json' => [GameImportFixtures::vehicle()]],
        [
            'formations' => 'nonexistent_formations.json',
            'vehicles' => 'vehicles.json',
        ],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Formations file not found')
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(0)
        ->and(GameDatum::query()->where('type', 'vehicle')->count())->toBe(1)
        ->and(Rule::query()->count())->toBe(3);
});

test('sop on the core module is imported and takes its name from the source title', function (): void {
    $sop = GameImportFixtures::portableSop();
    $game = GameImportFixture::coreGame(
        'SOP Game',
        'sop-game',
        ['sop.json' => $sop],
        ['sop' => 'sop.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 sop');

    expect(GameDatum::query()->where('type', 'sop')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'sop-asop')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'sop-asop')->firstOrFail();
    expect($datum->name)->toBe('Portable Sequence of Play')
        ->and($datum->content['title'])->toBe('Portable Sequence of Play')
        ->and($datum->content['id'])->toBe('asop');
});

test('sop import falls back to a generic name when the source title is absent', function (): void {
    $game = GameImportFixture::coreGame(
        'Untitled SOP Game',
        'untitled-sop-game',
        ['sop.json' => [...GameImportFixtures::portableSop(), 'title' => '']],
        ['sop' => 'sop.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 sop');

    $datum = GameDatum::query()->where('slug', 'sop-asop')->firstOrFail();
    expect($datum->name)->toBe('Sequence of Play');
});

test('tables on the core module are imported', function (): void {
    $game = GameImportFixture::coreGame(
        'Tables Game',
        'tables-game',
        ['tables.json' => [GameImportFixtures::table()]],
        ['tables' => 'tables.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'ift')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'ift')->firstOrFail();
    expect($datum->name)->toBe('Infantry Fire Table')
        ->and($datum->content['title'])->toBe('Portable Table');
});

test('a compiled Ambush table imports through import:game', function (): void {
    $tables = resolve(TableSourceCompiler::class)->compilePath(
        base_path('resources/tables/asl/ambush.yaml'),
    );
    $game = GameImportFixture::coreGame(
        'Ambush Tables Game',
        'ambush-tables-game',
        ['tables.json' => $tables],
        ['tables' => 'tables.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('type', 'table')->where('slug', 'ambush')->firstOrFail();

    expect($datum->name)->toBe('A11.4 Ambush')
        ->and($datum->content['title'])->toBe('A11.4 Ambush')
        ->and($datum->content['blocks'][0]['kind'])->toBe('modifier_list')
        ->and($datum->content['blocks'][0]['entries'])->toHaveCount(10);
});

test('a compiled IFT table imports through import:game', function (): void {
    $tables = resolve(TableSourceCompiler::class)->compilePath(
        base_path('resources/tables/asl/ift.yaml'),
    );
    $game = GameImportFixture::coreGame(
        'IFT Tables Game',
        'ift-tables-game',
        ['tables.json' => $tables],
        ['tables' => 'tables.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('type', 'table')->where('slug', 'ift')->firstOrFail();

    expect($datum->name)->toBe('A7 Infantry Fire Table (IFT)')
        ->and($datum->content['blocks'])->toHaveCount(3)
        ->and(array_column($datum->content['blocks'], 'kind'))->toBe(['grid', 'modifier_list', 'modifier_list'])
        ->and($datum->content['blocks'][0]['columns'])->toHaveCount(11)
        ->and($datum->content['blocks'][0]['rows'])->toHaveCount(16)
        ->and($datum->content['blocks'][1]['title'])->toBe('IFT FP MODIFIERS')
        ->and($datum->content['blocks'][2]['title'])->toBe('IFT DRM');
});

test('table import accepts nested table JSON without nested validation', function (): void {
    $content = [
        'title' => 'Trusted Table',
        'notes' => [['id' => 'Bad_ID', 'text' => 'See {{L:}}']],
        'blocks' => [[
            'id' => 'drm',
            'kind' => 'modifier_list',
            'title' => 'Modifiers',
            'columns' => [
                ['field' => 'value', 'label' => 'DRM'],
                ['field' => 'label', 'label' => 'Cause'],
            ],
            'entries' => [[
                'id' => 'one',
                'label' => 'See {{L:}}',
                'value' => '+1',
                'refs' => ['missing'],
            ]],
        ]],
    ];

    $game = GameImportFixture::coreGame(
        'Trusted Tables Game',
        'trusted-tables-game',
        ['tables.json' => [GameImportFixtures::table('trusted-table', 'Trusted Table', $content)]],
        ['tables' => 'tables.json'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('type', 'table')->where('slug', 'trusted-table')->firstOrFail();

    expect($datum->name)->toBe('Trusted Table')
        ->and($datum->content)->toBe($content);
});

test('table rows without an array content fail the import transaction', function (array $row): void {
    $game = GameImportFixture::coreGame(
        'Malformed Tables Game',
        'malformed-tables-game',
        ['tables.json' => [$row]],
        ['tables' => 'tables.json'],
    );

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('Invalid table "broken-table": content must be an array.');

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(0)
        ->and(System::query()->where('slug', 'malformed-tables-game')->exists())->toBeFalse();
})->with([
    'missing content' => [['slug' => 'broken-table', 'name' => 'Broken Table']],
    'non-array content' => [['slug' => 'broken-table', 'name' => 'Broken Table', 'content' => 'not an array']],
]);

test('a non-core module imports its own vehicles, ordnance, sop, and tables', function (): void {
    $sop = GameImportFixtures::portableSop();
    $game = GameImportFixture::create(
        'Expansion Data Game',
        'expansion-data-game',
        [
            GameImportFixtures::coreModule(['name' => 'Series Rules', 'slug' => 'bcs', 'path' => 'core.json', 'sop' => 'core_sop.json']),
            [
                'type' => 'module',
                'name' => 'Arracourt',
                'slug' => 'arracourt',
                'path' => 'exp.json',
                'vehicles' => 'exp_vehicles.json',
                'ordnance' => 'exp_ordnance.json',
                'sop' => 'exp_sop.json',
                'tables' => 'exp_tables.json',
            ],
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'core_sop.json' => [...$sop, 'title' => 'Core Sequence of Play'],
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'exp_vehicles.json' => [GameImportFixtures::vehicle('2001', ['name' => 'M4 Sherman', 'nation' => 'us'])],
            'exp_ordnance.json' => [GameImportFixtures::ordnance('1001', ['name' => '57mm AT Gun', 'nation' => 'us', 'type' => 'AT'])],
            'exp_sop.json' => [...$sop, 'title' => 'Expansion Sequence of Play'],
            'exp_tables.json' => [GameImportFixtures::table('exp-table', 'Expansion Table')],
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'expansion-data-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'bcs')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();

    expect(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'vehicle')->where('slug', 'vehicle-2001')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'ordnance')->where('slug', 'ordnance-1001')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'sop')->where('name', 'Expansion Sequence of Play')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'table')->where('slug', 'exp-table')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($core)->where('type', 'sop')->where('name', 'Core Sequence of Play')->exists())->toBeTrue();
});

test('a module that declares only game data is created without rules or an index', function (): void {
    $game = GameImportFixture::create(
        'Data Only Module Game',
        'data-only-module-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json', 'index' => null]),
            ['type' => 'module', 'name' => 'Tables Only', 'slug' => 'tables-only', 'tables' => 'tables.json'],
        ],
        [
            'core.json' => [GameImportFixtures::rule('1', ['title' => 'Core Rule'])],
            'tables.json' => [GameImportFixtures::table('only-table', 'Only Table')],
        ],
    );

    $game->import()->assertSuccessful();

    $system = System::query()->where('slug', 'data-only-module-game')->firstOrFail();
    $tablesOnly = Module::query()->where('system_id', $system->id)->where('slug', 'tables-only')->firstOrFail();

    expect($tablesOnly->is_core)->toBeFalse()
        ->and($tablesOnly->rules()->count())->toBe(0)
        ->and(GameDatum::query()->whereBelongsTo($tablesOnly)->where('type', 'table')->where('slug', 'only-table')->exists())->toBeTrue();
});

// ---------------------------------------------------------------------------
// --create-version and --fresh-with-versions
// ---------------------------------------------------------------------------

test('--create-version releases module-scoped index entries with intact Rule links', function (): void {
    $user = User::factory()->create(['email' => 'module-index-releaser@example.com']);
    $game = GameImportFixture::create(
        'Module Index Release Game',
        'module-index-release-game',
        [
            GameImportFixtures::coreModule(['path' => 'core.json']),
            GameImportFixtures::module(['name' => 'Arracourt', 'slug' => 'arracourt', 'index' => 'exp_idx.json']),
        ],
        [
            'core.json' => [GameImportFixtures::rule('A', ['title' => 'Core Rule'])],
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'idx.json' => [
                GameImportFixtures::indexEntry('Core Term', ['definition' => 'Core entry.', 'links' => ['A']]),
            ],
            'exp_idx.json' => [
                GameImportFixtures::indexEntry('Arracourt', ['definition' => 'A battle in Lorraine.', 'links' => ['E.1']]),
            ],
        ],
    );

    $game->import([
        '--user' => 'module-index-releaser@example.com',
        '--create-version' => '2.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'module-index-release-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();
    $coreVersion = ModuleVersion::query()->where('module_id', $core->id)->firstOrFail();
    $arracourtVersion = ModuleVersion::query()->where('module_id', $arracourt->id)->firstOrFail();

    actingAs($user);

    getJson(ApiUrls::versionContent($system, $arracourt, $arracourtVersion, 'index'))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonFragment([
            'term' => 'Arracourt',
            'module_id' => $arracourt->id,
            'relations' => ['rule_refs' => ['E.1']],
        ]);

    getJson(ApiUrls::versionContent($system, $core, $coreVersion, 'index'))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonFragment(['term' => 'Core Term', 'module_id' => $core->id]);
});

test('--create-version releases an existing module with pending draft changes', function (): void {
    $user = User::factory()->create(['email' => 'reimport-releaser@example.com']);
    $game = GameImportFixture::coreGame(
        'Reimport Release Game',
        'reimport-release-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import(['--user' => 'reimport-releaser@example.com'])->assertSuccessful();

    $system = System::query()->where('slug', 'reimport-release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $rule = $module->rules()->firstOrFail();

    $module->increment('draft_revision');
    ModuleDraftChange::factory()->state(['module_id' => $module->id])->create([
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    $game->import([
        '--user' => 'reimport-releaser@example.com',
        '--fresh' => true,
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $version = ModuleVersion::query()
        ->where('module_id', $module->id)
        ->where('version_string', '1.0')
        ->firstOrFail();

    expect(ModuleDraftChange::query()->where('module_version_id', $version->id)->count())->toBe(1);
});

test('--create-version groups pending semantic changes into one release note per entity', function (): void {
    $user = User::factory()->create(['email' => 'grouped-releaser@example.com']);
    $game = GameImportFixture::coreGame(
        'Grouped Release Game',
        'grouped-release-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import(['--user' => 'grouped-releaser@example.com'])->assertSuccessful();

    $system = System::query()->where('slug', 'grouped-release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $rule = $module->rules()->firstOrFail();
    $indexEntry = $module->indexEntries()->firstOrFail();

    $publishedVersion = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '0.9']);

    foreach ([
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Typo],
        ['entity_type' => 'index_entry', 'entity_id' => $indexEntry->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'index_entry', 'entity_id' => $indexEntry->id, 'classification' => DraftChangeClassification::Semantic],
    ] as $change) {
        ModuleDraftChange::factory()->state(['module_id' => $module->id])->create([
            ...$change,
            'changed_by' => $user->id,
        ]);
    }

    ModuleDraftChange::factory()->state(['module_id' => $module->id])->create([
        'module_version_id' => $publishedVersion->id,
        'entity_type' => 'index_entry',
        'entity_id' => $indexEntry->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    $game->import([
        '--user' => 'grouped-releaser@example.com',
        '--fresh' => true,
        '--create-version' => '2.0',
    ])->assertSuccessful();

    $version = ModuleVersion::query()
        ->where('module_id', $module->id)
        ->where('version_string', '2.0')
        ->firstOrFail();

    $notes = ModuleVersionReleaseNote::query()
        ->where('module_version_id', $version->id)
        ->get();

    expect($notes)->toHaveCount(2)
        ->and($notes->pluck('note')->unique()->values()->all())->toBe(['Included in imported release.'])
        ->and($notes->map(fn (ModuleVersionReleaseNote $note): string => $note->entity_type->value.':'.$note->entity_id)->sort()->values()->all())
        ->toBe(collect(['rule:'.$rule->id, 'index_entry:'.$indexEntry->id])->sort()->values()->all());
});

test('--fresh-with-versions deletes releases and pending drafts before reimporting', function (): void {
    $user = User::factory()->create(['email' => 'fresh-with-versions@example.com']);
    $game = GameImportFixture::coreGame(
        'Fresh With Versions Game',
        'fresh-with-versions-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import([
        '--user' => 'fresh-with-versions@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'fresh-with-versions-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $oldVersion = ModuleVersion::query()->where('module_id', $module->id)->firstOrFail();
    $rule = $module->rules()->firstOrFail();

    $module->increment('draft_revision');
    ModuleDraftChange::factory()->state(['module_id' => $module->id])->create([
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    $game->import([
        '--user' => 'fresh-with-versions@example.com',
        '--fresh-with-versions' => true,
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $newVersion = ModuleVersion::query()->where('module_id', $module->id)->firstOrFail();

    expect(ModuleVersion::query()->whereKey($oldVersion->id)->exists())->toBeFalse()
        ->and($newVersion->id)->not->toBe($oldVersion->id)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0)
        ->and($module->fresh()->draft_revision)->toBe(0);
});

test('--create-version refuses an existing version string before releasing anything', function (): void {
    User::factory()->create(['email' => 'duplicate-version@example.com']);
    $game = GameImportFixture::coreGame(
        'Duplicate Version Game',
        'duplicate-version-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import([
        '--user' => 'duplicate-version@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $versionCount = ModuleVersion::query()->count();

    $game->import([
        '--user' => 'duplicate-version@example.com',
        '--fresh' => true,
        '--create-version' => '1.0',
    ])
        ->assertFailed()
        ->expectsOutputToContain('already exists');

    expect(ModuleVersion::query()->count())->toBe($versionCount);
});

test('--create-version=1.0 releases every module with snapshots', function (): void {
    $user = User::factory()->create(['email' => 'releaser@example.com']);
    $game = GameImportFixture::coreGame(
        'Release Game',
        'release-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import([
        '--user' => 'releaser@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->firstOrFail();

    expect(ModuleVersion::query()->count())->toBe(1);
    $version = ModuleVersion::query()->where('module_id', $module->id)->firstOrFail();
    expect($version->version_string)->toBe('1.0')
        ->and($version->released_at)->not->toBeNull()
        ->and($version->released_by)->toBe($user->id)
        ->and(RuleVersion::query()->where('module_version_id', $version->id)->count())->toBe(3)
        ->and(IndexEntryVersion::query()->where('module_version_id', $version->id)->count())->toBe(2);
});

test('--create-version without a value defaults to "0.1"', function (): void {
    User::factory()->create(['email' => 'default-version@example.com']);
    $game = GameImportFixture::coreGame(
        'Default Version Game',
        'default-version-game',
        ['idx.json' => GameImportFixtures::simpleIndex()],
    );

    $game->import([
        '--user' => 'default-version@example.com',
        '--create-version' => true,
    ])->assertSuccessful();

    expect(ModuleVersion::query()->count())->toBe(1)
        ->and(ModuleVersion::query()->firstOrFail()->version_string)->toBe('0.1');
});

test('--create-version without a valid user warns and skips the release', function (): void {
    $game = GameImportFixture::coreGame('No User Release Game', 'no-user-release-game');

    $game->import(['--create-version' => '1.0'])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping version creation');

    expect(ModuleVersion::query()->count())->toBe(0);
});
