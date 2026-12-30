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
use Tests\Support\GameImportTestHelpers;
use Tests\Support\RecordingImportReporter;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\artisan;
use function Pest\Laravel\getJson;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * @return array<string, mixed>
 */
function importPortableTableContent(): array
{
    return [
        'title' => 'Portable Table',
        'notes' => [],
        'blocks' => [
            [
                'id' => 'drm',
                'kind' => 'modifier_list',
                'title' => 'Modifiers',
                'columns' => [
                    ['field' => 'value', 'label' => 'DRM'],
                    ['field' => 'label', 'label' => 'Cause'],
                ],
                'entries' => [
                    ['id' => 'one', 'label' => 'One', 'value' => '+1'],
                ],
            ],
        ],
    ];
}

/**
 * @return array<int, array<string, mixed>>
 */
function importPortableFormationRoster(): array
{
    return [
        [
            'id' => 'arracourt',
            'name' => 'Arracourt',
            'sides' => [
                [
                    'id' => 'allies',
                    'name' => 'Allies',
                    'formations' => [
                        [
                            'id' => 'cca-4-arm-bde',
                            'name' => 'CCA/4 Arm Bde',
                            'units' => [
                                ['id' => '10-arm-inf-bn', 'name' => '10 Arm Inf Bn', 'steps' => 4],
                                ['id' => '37-arm-bn', 'name' => '37 Arm Bn', 'steps' => 3],
                            ],
                        ],
                    ],
                    'independents' => [
                        ['id' => '602-td-bn', 'name' => '602 TD Bn', 'steps' => 3],
                    ],
                ],
                [
                    'id' => 'germans',
                    'name' => 'Germans',
                    'formations' => [
                        [
                            'id' => '11-pz-div',
                            'name' => '11 Pz Div',
                            'units' => [
                                ['id' => 'i-15-pz-bn', 'name' => 'I/15 Pz Bn', 'steps' => 2],
                            ],
                        ],
                    ],
                    'independents' => [
                        ['id' => '959-sec-static-bn', 'name' => '959 Sec Static Bn', 'steps' => 3],
                    ],
                ],
            ],
        ],
    ];
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

$simpleGameRules = [
    ['number' => 'A', 'title' => 'Section A', 'content' => null, 'children' => [
        ['number' => 'A.1', 'title' => 'Rule A.1', 'content' => 'Content A.1', 'children' => []],
    ]],
    ['number' => 'B', 'title' => 'Section B', 'content' => 'Content B', 'children' => []],
];

$simpleGameIndex = [
    ['term' => 'Alpha', 'definition' => 'The first', 'notes' => null, 'links' => ['A.1'], 'references' => [], 'children' => []],
    ['term' => 'Beta', 'definition' => 'The second', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
];

$portableSop = [
    'title' => 'Portable Sequence of Play',
    'topics' => [
        'groups' => [
            [
                'slug' => 'setup',
                'label' => 'Setup',
                'ref' => 'SR',
                'topics' => [
                    ['slug' => 'setup-general', 'label' => 'General', 'ref' => 'SR1'],
                ],
            ],
        ],
    ],
    'intro' => [
        ['nodes' => [['text' => 'This is the portable sequence of play.']]],
    ],
    'pre_game' => [
        'label' => 'Pre-game',
        'description' => [
            ['nodes' => [['text' => 'Prepare the map.', 'tags' => 'setup-general']]],
        ],
        'items' => [
            [
                'indent' => 0,
                'lines' => [
                    ['nodes' => [['text' => 'Place units.']]],
                ],
            ],
        ],
    ],
    'phases' => [
        [
            'slug' => 'rally',
            'label' => 'Rally Phase',
            'marker' => ['text' => 'Rally'],
            'description' => [
                ['nodes' => [['text' => 'Rally broken units.']]],
            ],
            'parts' => [
                [
                    'slug' => 'rally-part',
                    'label' => 'Rally',
                    'steps' => [
                        [
                            'ref' => '1',
                            'actor' => 'Player',
                            'lines' => [
                                ['nodes' => [['text' => 'Rally each unit.']]],
                            ],
                        ],
                    ],
                ],
            ],
        ],
    ],
];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('manifest loader defaults toc_depth to 0 when omitted', function (): void {
    $dir = GameImportTestHelpers::makeGameDir([
        'name' => 'Default Toc Depth',
        'slug' => 'default-toc-depth',
        'modules' => [],
    ]);

    $manifest = resolve(GameImportManifestLoader::class)->load($dir);

    expect($manifest->tocDepth)->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('manifest loader reads toc_depth from index.json', function (int $tocDepth): void {
    $dir = GameImportTestHelpers::makeGameDir([
        'name' => 'Explicit Toc Depth',
        'slug' => 'explicit-toc-depth',
        'toc_depth' => $tocDepth,
        'modules' => [],
    ]);

    $manifest = resolve(GameImportManifestLoader::class)->load($dir);

    expect($manifest->tocDepth)->toBe($tocDepth);

    GameImportTestHelpers::removeGameDir($dir);
})->with([
    'zero' => 0,
    'one' => 1,
]);

test('manifest loader rejects invalid toc_depth values', function (mixed $tocDepth): void {
    $dir = GameImportTestHelpers::makeGameDir([
        'name' => 'Invalid Toc Depth',
        'slug' => 'invalid-toc-depth',
        'toc_depth' => $tocDepth,
        'modules' => [],
    ]);

    try {
        resolve(GameImportManifestLoader::class)->load($dir);
        $this->fail('Expected an invalid toc_depth to throw DomainException.');
    } catch (DomainException $domainException) {
        expect($domainException->getMessage())->toContain('toc_depth');
    } finally {
        GameImportTestHelpers::removeGameDir($dir);
    }
})->with([
    'negative' => -1,
    'string' => '1',
    'float' => 1.5,
    'boolean' => true,
    'null' => null,
]);

test('happy path: creates system, modules, rules and index from index.json', function () use ($simpleGameRules, $simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Advanced Squad Leader',
            'slug' => 'asl',
            'modules' => [
                ['type' => 'core', 'name' => 'Core Rules', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Import complete.');

    expect(System::query()->where('slug', 'asl')->exists())->toBeTrue();
    expect(Module::query()->where('slug', 'core')->exists())->toBeTrue();
    expect(Rule::query()->count())->toBe(3);
    expect(IndexEntry::query()->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('system slug falls back to directory basename when absent from index.json', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Battalion Combat Series',
            'modules' => [
                ['type' => 'core', 'name' => 'Series Rules', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $slug = basename($dir);
    expect(System::query()->where('slug', $slug)->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('module slug falls back to type when slug absent from module definition', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Some Game',
            'slug' => 'some-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core Rules', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Module::query()->where('slug', 'core')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--fresh flag wipes existing rules and index entries before reimporting', function () use ($simpleGameRules, $simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Test Game',
            'slug' => 'test-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->count())->toBe(3);
    expect(IndexEntry::query()->count())->toBe(2);

    // Second import with --fresh: counts stay the same (not doubled)
    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    expect(Rule::query()->count())->toBe(3);
    expect(IndexEntry::query()->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing rules file warns and skips that module without aborting', function () use ($simpleGameRules, $simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Partial Game',
            'slug' => 'partial-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'missing.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    // Core module rules should have been imported; expansion skipped
    expect(Rule::query()->count())->toBe(3);
    expect(Module::query()->where('slug', 'exp')->exists())->toBeFalse();

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing index file warns but still imports modules', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'No Index Game',
            'slug' => 'no-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'missing_idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(Rule::query()->count())->toBe(3);
    expect(IndexEntry::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('non-existent directory exits with failure', function (): void {
    artisan('import:game', ['path' => '/tmp/does-not-exist-olgur-test'])
        ->assertFailed()
        ->expectsOutputToContain('Directory not found');
});

test('import writes manifest toc_depth into system config on create', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Import Toc Depth',
            'slug' => 'import-toc-depth',
            'global_rule_numbers' => true,
            'toc_depth' => 1,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'import-toc-depth')->firstOrFail();

    expect($system->config?->tocDepth)->toBe(1)
        ->and($system->config?->globalRuleNumbers)->toBeTrue()
        ->and($system->config?->proofreadThreshold)->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('import updates existing system toc_depth while preserving unrelated system config and immutable global_rule_numbers', function () use ($simpleGameRules): void {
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

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Updated System',
            'slug' => 'toc-update',
            'global_rule_numbers' => true,
            'toc_depth' => 1,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'toc-update')->firstOrFail();

    expect($system->config?->toArray())->toBe([
        'global_rule_numbers' => false,
        'toc_depth' => 1,
        'cover_image' => 'https://example.com/existing.png',
        'proofread_threshold' => 7,
        'collapse_examples' => true,
        'show_images' => false,
    ]);

    GameImportTestHelpers::removeGameDir($dir);
});

test('import updates existing system with null config using typed defaults', function () use ($simpleGameRules): void {
    System::factory()->create([
        'slug' => 'null-config-update',
        'name' => 'Existing System',
        'config' => null,
    ]);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Updated System',
            'slug' => 'null-config-update',
            'global_rule_numbers' => true,
            'toc_depth' => 1,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'null-config-update')->firstOrFail();

    expect($system->config?->toArray())->toBe([
        'global_rule_numbers' => false,
        'toc_depth' => 1,
        'cover_image' => null,
        'proofread_threshold' => 3,
        'collapse_examples' => false,
        'show_images' => true,
    ]);

    GameImportTestHelpers::removeGameDir($dir);
});

test('system config is not overwritten on second import', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Config Test',
            'slug' => 'config-test',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'config-test')->first();
    expect($system->config?->globalRuleNumbers)->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('is_core is set correctly for core and expansion modules', function () use ($simpleGameRules): void {
    $expansionRules = [['number' => 'X1', 'title' => 'X Section', 'content' => null, 'children' => []]];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Multi Module',
            'slug' => 'multi-module',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'exp.json' => $expansionRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $core = Module::query()->where('slug', 'core')->first();
    $exp = Module::query()->where('slug', 'exp')->first();

    expect($core->is_core)->toBeTrue();
    expect($exp->is_core)->toBeFalse();

    GameImportTestHelpers::removeGameDir($dir);
});

test('reimporting with a renamed core slug updates the existing core module in place', function () use ($simpleGameRules, $simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Renamed Core Game',
            'slug' => 'renamed-core-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Series Rules', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'renamed-core-game')->firstOrFail();
    $originalCoreId = $system->coreModule()?->id;

    file_put_contents($dir.'/index.json', json_encode([
        'name' => 'Renamed Core Game',
        'slug' => 'renamed-core-game',
        'modules' => [
            ['type' => 'core', 'name' => 'Series Rules', 'slug' => 'bcs', 'path' => 'rules.json', 'index' => 'idx.json'],
        ],
    ]));

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    $core = $system->coreModule();

    expect($core?->id)->toBe($originalCoreId)
        ->and($core?->slug)->toBe('bcs')
        ->and(Module::query()->whereBelongsTo($system)->count())->toBe(1)
        ->and(Module::query()->whereBelongsTo($system)->where('slug', 'core')->exists())->toBeFalse()
        ->and(Rule::query()->where('module_id', $originalCoreId)->count())->toBe(3)
        ->and(IndexEntry::query()->where('module_id', $originalCoreId)->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a declared core takes over an existing module slug instead of renaming the old core', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Core Slug Conflict Game',
            'slug' => 'core-slug-conflict-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json'],
                ['type' => 'module', 'name' => 'Bcs', 'slug' => 'bcs', 'path' => 'bcs.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'bcs.json' => $simpleGameRules,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    file_put_contents($dir.'/index.json', json_encode([
        'name' => 'Core Slug Conflict Game',
        'slug' => 'core-slug-conflict-game',
        'modules' => [
            ['type' => 'core', 'name' => 'Bcs', 'slug' => 'bcs', 'path' => 'bcs.json'],
        ],
    ]));

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'core-slug-conflict-game')->firstOrFail();
    $oldCore = Module::query()->whereBelongsTo($system)->where('slug', 'core')->firstOrFail();

    expect($system->coreModule()?->slug)->toBe('bcs')
        ->and($oldCore->is_core)->toBeFalse()
        ->and(Module::query()->whereBelongsTo($system)->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('relative path is resolved relative to Laravel base path', function () use ($simpleGameRules): void {
    $basePath = base_path();
    $relDir = 'tmp_game_test_'.uniqid('', true);
    $absDir = $basePath.'/'.$relDir;
    mkdir($absDir, 0o755, true);

    file_put_contents($absDir.'/index.json', json_encode([
        'name' => 'Relative Game',
        'slug' => 'relative-game',
        'modules' => [
            ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
        ],
    ]));
    file_put_contents($absDir.'/rules.json', json_encode($simpleGameRules));
    file_put_contents($absDir.'/idx.json', json_encode([]));

    artisan('import:game', ['path' => $relDir])->assertSuccessful();

    expect(System::query()->where('slug', 'relative-game')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($absDir);
});

test('directory exists but has no index.json exits with failure', function (): void {
    $dir = sys_get_temp_dir().'/game_noindex_'.uniqid('', true);
    mkdir($dir, 0o755, true);

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('index.json not found');

    rmdir($dir);
});

test('manifest with no name field uses slug as system name', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'slug' => 'nameless-game',
            'modules' => [
                ['type' => 'core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'nameless-game')->first();
    expect($system->name)->toBe('nameless-game');

    GameImportTestHelpers::removeGameDir($dir);
});

test('module with no name field uses slug as module name', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Named Game',
            'slug' => 'named-game',
            'modules' => [
                ['type' => 'core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $module = Module::query()->where('slug', 'core')->first();
    expect($module->name)->toBe('core');

    GameImportTestHelpers::removeGameDir($dir);
});

test('manifest with no index key skips index import with warning', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'No Index Key Game',
            'slug' => 'no-index-key',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json'],
            ],
            // no 'index' key
        ],
        [
            'rules.json' => $simpleGameRules,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping index import');

    expect(Rule::query()->count())->toBe(3);
    expect(IndexEntry::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('index entries with references are stored as see_also in relations', function (): void {
    $indexWithRefs = [
        ['term' => 'APCR', 'definition' => 'A round', 'notes' => null, 'links' => ['C.8.1'], 'references' => ['AP', 'APDS'], 'children' => []],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Refs Game',
            'slug' => 'refs-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => [['number' => '1', 'title' => 'R', 'content' => null, 'children' => []]],
            'idx.json' => $indexWithRefs,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $entry = IndexEntry::query()->where('term', 'APCR')->first();
    expect($entry->relations['see_also'])->toBe(['AP', 'APDS']);
    expect($entry->relations['rule_refs'])->toBe(['C.8.1']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('index entries with nested children import correctly with parent_id', function (): void {
    $nestedIndex = [
        [
            'term' => 'Parent Term',
            'definition' => null,
            'notes' => null,
            'links' => [],
            'references' => [],
            'children' => [
                ['term' => 'Child Term', 'definition' => 'Child def', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Nested Index Game',
            'slug' => 'nested-idx-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => [['number' => '1', 'title' => 'R', 'content' => null, 'children' => []]],
            'idx.json' => $nestedIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(IndexEntry::query()->count())->toBe(2);
    $parent = IndexEntry::query()->where('term', 'Parent Term')->first();
    $child = IndexEntry::query()->where('term', 'Child Term')->first();
    expect($child->parent_id)->toBe($parent->id);

    GameImportTestHelpers::removeGameDir($dir);
});

test('module-level index entries import into their declared module and keep their scope on reimport', function () use ($simpleGameRules, $simpleGameIndex): void {
    $moduleIndex = [
        [
            'term' => 'Arracourt',
            'definition' => 'A battle in Lorraine.',
            'notes' => null,
            'links' => ['E.1'],
            'references' => ['Alpha'],
            'children' => [
                ['term' => 'Arracourt Child', 'definition' => 'Nested entry.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Module Index Game',
            'slug' => 'module-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Arracourt', 'slug' => 'arracourt', 'path' => 'exp.json', 'index' => 'exp_idx.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
            'idx.json' => $simpleGameIndex,
            'exp_idx.json' => $moduleIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->count())->toBe(2);
    expect(IndexEntry::query()->where('module_id', $arracourt->id)->count())->toBe(2);

    $entry = IndexEntry::query()->where('term', 'Arracourt')->firstOrFail();
    expect($entry->module_id)->toBe($arracourt->id)
        ->and($entry->relations['rule_refs'])->toBe(['E.1'])
        ->and($entry->relations['see_also'])->toBe(['Alpha']);

    $child = IndexEntry::query()->where('term', 'Arracourt Child')->firstOrFail();
    expect($child->module_id)->toBe($arracourt->id)
        ->and($child->parent_id)->toBe($entry->id);

    // A fresh reimport replaces both modules' entries without losing scope.
    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    expect(IndexEntry::query()->where('module_id', $core->id)->count())->toBe(2);
    expect(IndexEntry::query()->where('module_id', $arracourt->id)->count())->toBe(2);
    expect(IndexEntry::query()->where('term', 'Arracourt')->firstOrFail()->module_id)->toBe($arracourt->id);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a module that declares only an index is created and indexed without rules', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Index Only Game',
            'slug' => 'index-only-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Setting Book', 'slug' => 'setting', 'index' => 'setting_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Rule', 'content' => null, 'children' => []]],
            'idx.json' => [],
            'setting_idx.json' => [
                ['term' => 'Setting Term', 'definition' => 'Only in the setting.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'index-only-game')->firstOrFail();
    $setting = Module::query()->where('system_id', $system->id)->where('slug', 'setting')->firstOrFail();

    expect(Rule::query()->where('module_id', $setting->id)->count())->toBe(0);
    expect(IndexEntry::query()->where('module_id', $setting->id)->where('term', 'Setting Term')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('a declared module index that is missing warns and still imports its rules', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Module Index Game',
            'slug' => 'missing-module-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json', 'index' => 'missing_exp_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Index file not found for module "exp"');

    $system = System::query()->where('slug', 'missing-module-index-game')->firstOrFail();
    $exp = Module::query()->where('system_id', $system->id)->where('slug', 'exp')->firstOrFail();

    expect(Rule::query()->where('module_id', $exp->id)->count())->toBe(1);
    expect(IndexEntry::query()->where('module_id', $exp->id)->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a core module index imports across a fresh reimport', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Core Module Index Game',
            'slug' => 'core-module-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'core_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'core_idx.json' => [
                ['term' => 'Module Index Term', 'definition' => 'From the Core module.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'core-module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a malformed module index fails a fresh reimport and preserves prior content', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Malformed Module Index Game',
            'slug' => 'malformed-module-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json', 'index' => 'exp_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
            'idx.json' => [],
            'exp_idx.json' => [
                ['term' => 'Expansion Term', 'definition' => 'Prior entry.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    $exp = Module::query()->where('slug', 'exp')->firstOrFail();
    $priorEntry = IndexEntry::query()->where('module_id', $exp->id)->where('term', 'Expansion Term')->firstOrFail();

    file_put_contents($dir.'/exp_idx.json', '{"term": "broken"');

    artisan('import:game', ['path' => $dir, '--fresh' => true])
        ->assertFailed()
        ->expectsOutputToContain('Could not parse');

    expect(IndexEntry::query()->where('module_id', $exp->id)->where('term', 'Expansion Term')->first()?->id)
        ->toBe($priorEntry->id);
    expect(Rule::query()->where('module_id', $exp->id)->where('number', 'E.1')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('a valid empty module index deliberately clears that module on a fresh reimport', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Empty Module Index Game',
            'slug' => 'empty-module-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json', 'index' => 'exp_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
            'idx.json' => [
                ['term' => 'Core Term', 'definition' => 'Core entry.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
            'exp_idx.json' => [
                ['term' => 'Expansion Term', 'definition' => 'Prior entry.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    file_put_contents($dir.'/exp_idx.json', '[]');

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    $system = System::query()->where('slug', 'empty-module-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $exp = Module::query()->where('system_id', $system->id)->where('slug', 'exp')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $exp->id)->count())->toBe(0);
    expect(IndexEntry::query()->where('module_id', $core->id)->where('term', 'Core Term')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('a fresh reimport preserves the core index when its declared file is missing', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Core Index Game',
            'slug' => 'missing-core-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'core_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'core_idx.json' => [
                ['term' => 'Module Index Term', 'definition' => 'From the Core module.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    unlink($dir.'/core_idx.json');

    artisan('import:game', ['path' => $dir, '--fresh' => true])
        ->assertSuccessful()
        ->expectsOutputToContain('Index file not found for module "core"');

    $system = System::query()->where('slug', 'missing-core-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a malformed core index fails a fresh reimport and preserves prior content', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Malformed Core Index Game',
            'slug' => 'malformed-core-index-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'core_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'core_idx.json' => [
                ['term' => 'Module Index Term', 'definition' => 'From the Core module.', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    file_put_contents($dir.'/core_idx.json', 'not valid json');

    artisan('import:game', ['path' => $dir, '--fresh' => true])
        ->assertFailed()
        ->expectsOutputToContain('Could not parse');

    $system = System::query()->where('slug', 'malformed-core-index-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();

    expect(IndexEntry::query()->where('module_id', $core->id)->pluck('term')->all())
        ->toBe(['Module Index Term']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('json files with escaped characters in strings are parsed correctly', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Escape Game',
            'slug' => 'escape-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => [['number' => '1', 'title' => 'Rule with \"quotes\"', 'content' => "Line 1\nLine 2", 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->count())->toBe(1);

    GameImportTestHelpers::removeGameDir($dir);
});

test('json files with line and block comments are parsed correctly', function (): void {
    $dir = sys_get_temp_dir().'/game_comments_'.uniqid('', true);
    mkdir($dir, 0o755, true);

    file_put_contents($dir.'/index.json', '{
        /* game manifest */
        "name": "Comment Game",
        "slug": "comment-game",
        "modules": [
            // core module
            {"type": "core", "name": "Core", "slug": "core", "path": "rules.json", "index": "idx.json"}
        ]
    }');

    file_put_contents($dir.'/rules.json', '[
        // first rule
        {"number": "1", "title": "Rule One", "content": null, "children": []}
    ]');

    file_put_contents($dir.'/idx.json', '[
        /* entry */ {"term": "Alpha", "definition": "First", "children": []}
    ]');

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->count())->toBe(1);
    expect(IndexEntry::query()->where('term', 'Alpha')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('json files with line comments, block comments, and trailing commas import', function (): void {
    $dir = sys_get_temp_dir().'/game_trailing_commas_'.uniqid('', true);
    mkdir($dir, 0o755, true);

    file_put_contents($dir.'/index.json', '{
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

    file_put_contents($dir.'/rules.json', '[
        // first rule
        {
            "number": "1",
            "title": "Rule with // slashes and /* markers */",
            "content": "See http://example.com/a",
            "children": [],
        },
    ]');

    file_put_contents($dir.'/idx.json', '[
        /* entry */ {"term": "Alpha", "definition": "First", "children": [],},
    ]');

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $rule = Rule::query()->firstOrFail();
    expect($rule->title)->toBe('Rule with // slashes and /* markers */')
        ->and($rule->content)->toBe('See http://example.com/a')
        ->and(IndexEntry::query()->where('term', 'Alpha')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('import orchestration is callable without console argument handling', function () use ($simpleGameRules, $simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Callable Game',
            'slug' => 'callable-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    $reporter = new RecordingImportReporter();

    $success = resolve(GameImporter::class)->execute($dir, new GameImportOptions(), $reporter);

    expect($success)->toBeTrue()
        ->and($reporter->messages)->toContain('Import complete.')
        ->and(System::query()->where('slug', 'callable-game')->exists())->toBeTrue()
        ->and(Rule::query()->count())->toBe(3)
        ->and(IndexEntry::query()->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('callable import reports manifest failures without console argument handling', function (): void {
    $reporter = new RecordingImportReporter();

    $success = resolve(GameImporter::class)->execute('/tmp/does-not-exist-olgur-callable', new GameImportOptions(), $reporter);

    expect($success)->toBeFalse()
        ->and($reporter->messages)->toHaveCount(1)
        ->and($reporter->messages[0])->toContain('Directory not found');
});

test('manifest with no core synthesizes an empty core', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'No Core Game',
            'slug' => 'no-core-game',
            'modules' => [
                ['type' => 'module', 'name' => 'Expansion Only', 'slug' => 'exp', 'path' => 'rules.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
        ]
    );

    artisan('import:game', ['path' => $dir])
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

    GameImportTestHelpers::removeGameDir($dir);
});

test('manifest with no core but a module slugged core uses it as the core', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Slugged Core Game',
            'slug' => 'slugged-core-game',
            'modules' => [
                ['type' => 'module', 'name' => 'Manifest Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'slugged-core-game')->firstOrFail();

    expect($system->modules()->where('is_core', true)->count())->toBe(1)
        ->and($system->coreModule()?->name)->toBe('Manifest Core')
        ->and($system->coreModule()?->sort_order)->toBe(0)
        ->and(Rule::query()->where('module_id', $system->coreModule()?->id)->count())->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a declared core with a missing rules file is created empty', function () use ($simpleGameIndex): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Empty Declared Core Game',
            'slug' => 'empty-declared-core-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'missing.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('creating an empty core');

    $system = System::query()->where('slug', 'empty-declared-core-game')->firstOrFail();

    expect($system->modules()->where('is_core', true)->count())->toBe(1)
        ->and($system->coreModule()?->rules()->count())->toBe(0)
        ->and(IndexEntry::query()->where('module_id', $system->coreModule()?->id)->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('manifest with duplicate cores fails without partial writes', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Duplicate Core Game',
            'slug' => 'duplicate-core-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core One', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
                ['type' => 'core', 'name' => 'Core Two', 'slug' => 'core-two', 'path' => 'missing.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('more than one core');

    expect(System::query()->count())->toBe(0)
        ->and(Module::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global rule numbers reject cross-module duplicates without partial writes', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Global Duplicate Game',
            'slug' => 'global-duplicate-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('A.1');

    expect(System::query()->count())->toBe(0)
        ->and(Module::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global duplicate validation still runs when no index path is defined', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'No Index Duplicate Game',
            'slug' => 'no-index-duplicate-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertFailed();

    expect(System::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global duplicate validation still runs when the index file is missing and preserves prior data', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'missing-index-duplicate-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Index Duplicate Game',
            'slug' => 'missing-index-duplicate-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'missing_idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core New', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion New', 'content' => null, 'children' => []]],
        ]
    );

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertFailed();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['A.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['B.1']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global import validation skips module definitions without a readable rules file', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Global Skipped Files Game',
            'slug' => 'global-skipped-files-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'No Path', 'slug' => 'no-path'],
                ['type' => 'module', 'name' => 'Missing', 'slug' => 'missing', 'path' => 'missing.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->count())->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global rule number conflicts follow the database collation for case variants', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Global Case Game',
            'slug' => 'global-case-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'a.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('Global rule number conflict');

    expect(Rule::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('local rule numbers allow cross-module duplicates on import', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Local Duplicate Game',
            'slug' => 'local-duplicate-game',
            'global_rule_numbers' => false,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => '1.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->where('number', '1.1')->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('an existing system config overrides the manifest for global number checks', function (): void {
    System::factory()->withGlobalRuleNumbers()->create(['slug' => 'existing-global-game']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Existing Global Game',
            'slug' => 'existing-global-game',
            'global_rule_numbers' => false,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('A.1');

    GameImportTestHelpers::removeGameDir($dir);
});

test('an existing local-number config allows duplicates even when the manifest says global', function (): void {
    System::factory()->withoutGlobalRuleNumbers()->create(['slug' => 'existing-local-game']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Existing Local Game',
            'slug' => 'existing-local-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1.1', 'title' => 'Core', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => '1.1', 'title' => 'Expansion', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(Rule::query()->where('number', '1.1')->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a failed global duplicate import preserves prior system data', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'preserve-global-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Preserve Global Game',
            'slug' => 'preserve-global-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A.1', 'title' => 'Core New', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion New', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertFailed();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['A.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['B.1']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a fresh reimport validates numbers against the final replacement state', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create(['slug' => 'swap-global-game']);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $exp = Module::factory()->for($system)->create(['slug' => 'exp', 'sort_order' => 1]);
    Rule::factory()->for($core)->create(['number' => 'A.1']);
    Rule::factory()->for($exp)->create(['number' => 'B.1']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Swap Global Game',
            'slug' => 'swap-global-game',
            'global_rule_numbers' => true,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'B.1', 'title' => 'Core Swapped', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'A.1', 'title' => 'Expansion Swapped', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    expect(Rule::query()->whereBelongsTo($core)->pluck('number')->all())->toBe(['B.1'])
        ->and(Rule::query()->whereBelongsTo($exp)->pluck('number')->all())->toBe(['A.1']);

    GameImportTestHelpers::removeGameDir($dir);
});

test('global_rule_numbers key in manifest is used for system config', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Structure Override Game',
            'slug' => 'structure-override',
            'global_rule_numbers' => false,
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'structure-override')->first();
    expect($system->config?->globalRuleNumbers)->toBeFalse();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--user option makes the user an admin of the imported system', function () use ($simpleGameRules): void {
    $user = User::factory()->create(['email' => 'admin@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'User Admin Game',
            'slug' => 'user-admin-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--user' => 'admin@example.com'])
        ->assertSuccessful()
        ->expectsOutputToContain('admin of system');

    $system = System::query()->where('slug', 'user-admin-game')->firstOrFail();
    $membership = Membership::query()
        ->where('user_id', $user->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership)->not->toBeNull();
    expect($membership->admin)->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--user option promotes existing membership to admin', function () use ($simpleGameRules): void {
    $user = User::factory()->create(['email' => 'existing@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Promote Admin Game',
            'slug' => 'promote-admin-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'promote-admin-game')->firstOrFail();

    Membership::factory()->create(['user_id' => $user->id, 'system_id' => $system->id, 'admin' => false]);

    artisan('import:game', ['path' => $dir, '--user' => 'existing@example.com', '--fresh' => true])->assertSuccessful();

    $membership = Membership::query()
        ->where('user_id', $user->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership->admin)->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--user option warns when user email is not found', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Unknown User Game',
            'slug' => 'unknown-user-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--user' => 'nobody@example.com'])
        ->assertSuccessful()
        ->expectsOutputToContain('No user found with email');

    GameImportTestHelpers::removeGameDir($dir);
});

test('--user option subscribes user to all modules with editor access', function () use ($simpleGameRules): void {
    $expansionRules = [['number' => 'X1', 'title' => 'X Section', 'content' => null, 'children' => []]];
    $user = User::factory()->create(['email' => 'subscriber@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Subscribe Game',
            'slug' => 'subscribe-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'exp.json' => $expansionRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--user' => 'subscriber@example.com'])->assertSuccessful();

    $system = System::query()->where('slug', 'subscribe-game')->firstOrFail();

    $system->modules()->each(function (Module $module) use ($user): void {
        $subscription = Subscription::query()
            ->where('user_id', $user->id)
            ->where('module_id', $module->id)
            ->first();

        expect($subscription)->not->toBeNull();
        expect($subscription->editor)->toBeTrue();
    });

    GameImportTestHelpers::removeGameDir($dir);
});

test('--user option subscribes the user to core as editor even when core is not first', function () use ($simpleGameRules): void {
    $expansionRules = [['number' => 'X1', 'title' => 'X Section', 'content' => null, 'children' => []]];
    $user = User::factory()->create(['email' => 'core-order@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Core Order Game',
            'slug' => 'core-order-game',
            'modules' => [
                ['type' => 'module', 'name' => 'Expansion', 'slug' => 'exp', 'path' => 'exp.json'],
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'exp.json' => $expansionRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--user' => 'core-order@example.com'])->assertSuccessful();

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

    GameImportTestHelpers::removeGameDir($dir);
});

// ---------------------------------------------------------------------------
// Vehicle and ordnance importing
// ---------------------------------------------------------------------------

test('vehicles on the core module are imported', function () use ($simpleGameRules): void {
    $vehicles = [
        ['id' => '2001', 'name' => 'PzKpfw IB', 'nation' => 'german', 'type' => 'Tt'],
        ['id' => '2002', 'name' => 'PzKpfw IIA', 'nation' => 'german', 'type' => 'Tt'],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Vehicle Game',
            'slug' => 'vehicle-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'vehicles' => 'vehicles.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'vehicles.json' => $vehicles,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 2 vehicles');

    expect(GameDatum::query()->where('type', 'vehicle')->count())->toBe(2);
    expect(GameDatum::query()->where('slug', 'vehicle-2001')->exists())->toBeTrue();
    expect(GameDatum::query()->where('slug', 'vehicle-2002')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'vehicle-2001')->first();
    expect($datum->name)->toBe('PzKpfw IB');

    GameImportTestHelpers::removeGameDir($dir);
});

test('ordnance on the core module is imported', function () use ($simpleGameRules): void {
    $ordnance = [
        ['id' => '1001', 'name' => '5cm leGrW 36', 'nation' => 'german', 'type' => 'MTR'],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Ordnance Game',
            'slug' => 'ordnance-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'ordnance' => 'ordnance.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'ordnance.json' => $ordnance,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 ordnance');

    expect(GameDatum::query()->where('type', 'ordnance')->count())->toBe(1);
    expect(GameDatum::query()->where('slug', 'ordnance-1001')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'ordnance-1001')->first();
    expect($datum->name)->toBe('5cm leGrW 36');

    GameImportTestHelpers::removeGameDir($dir);
});

test('--fresh flag deletes and reimports vehicles and ordnance', function () use ($simpleGameRules): void {
    $vehicles = [
        ['id' => '2001', 'name' => 'PzKpfw IB', 'nation' => 'german', 'type' => 'Tt'],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Fresh Game Data',
            'slug' => 'fresh-game-data',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'vehicles' => 'vehicles.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'vehicles.json' => $vehicles,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'vehicle')->count())->toBe(1);

    // Second import with --fresh: count stays 1 (deleted then reimported)
    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'vehicle')->count())->toBe(1);

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing vehicles file warns and continues without aborting', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Vehicles Game',
            'slug' => 'missing-vehicles-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'vehicles' => 'nonexistent_vehicles.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', 'vehicle')->count())->toBe(0);
    expect(Rule::query()->count())->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing ordnance file warns and continues without aborting', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Ordnance Game',
            'slug' => 'missing-ordnance-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'ordnance' => 'nonexistent_ordnance.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', 'ordnance')->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('formations on a module are imported as normalized formation game data', function () use ($simpleGameRules): void {
    $roster = importPortableFormationRoster();

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Formation Game',
            'slug' => 'formation-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Series Rules', 'slug' => 'bcs', 'path' => 'core.json'],
                [
                    'type' => 'module',
                    'name' => 'Arracourt',
                    'slug' => 'arracourt',
                    'data' => [
                        'formations' => 'arracourt_formations.json',
                    ],
                ],
            ],
        ],
        [
            'core.json' => $simpleGameRules,
            'arracourt_formations.json' => $roster,
        ]
    );

    artisan('import:game', ['path' => $dir])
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

    GameImportTestHelpers::removeGameDir($dir);
});

test('formation import does not change other game data types', function () use ($simpleGameRules): void {
    $roster = importPortableFormationRoster();
    $vehicles = [['id' => '2001', 'name' => 'PzKpfw IB', 'nation' => 'german', 'type' => 'Tt']];
    $ordnance = [['id' => '1001', 'name' => '5cm leGrW 36', 'nation' => 'german', 'type' => 'MTR']];
    $sop = ['title' => 'Portable Sequence of Play', 'phases' => []];
    $tables = [['slug' => 'ift', 'name' => 'Infantry Fire Table', 'content' => importPortableTableContent()]];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Formation Coexist Game',
            'slug' => 'formation-coexist-game',
            'modules' => [
                [
                    'type' => 'core',
                    'name' => 'Core',
                    'slug' => 'core',
                    'path' => 'rules.json',
                    'index' => 'idx.json',
                    'formations' => 'formations.json',
                    'vehicles' => 'vehicles.json',
                    'ordnance' => 'ordnance.json',
                    'sop' => 'sop.json',
                    'tables' => 'tables.json',
                ],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'formations.json' => $roster,
            'vehicles.json' => $vehicles,
            'ordnance.json' => $ordnance,
            'sop.json' => $sop,
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1)
        ->and(GameDatum::query()->where('type', 'vehicle')->where('slug', 'vehicle-2001')->exists())->toBeTrue()
        ->and(GameDatum::query()->where('type', 'ordnance')->where('slug', 'ordnance-1001')->exists())->toBeTrue()
        ->and(GameDatum::query()->where('type', 'sop')->where('slug', 'sop-asop')->firstOrFail()->name)->toBe('Portable Sequence of Play')
        ->and(GameDatum::query()->where('type', 'table')->where('slug', 'ift')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--fresh flag deletes and reimports formations', function () use ($simpleGameRules): void {
    $roster = importPortableFormationRoster();

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Fresh Formations Game',
            'slug' => 'fresh-formations-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'formations' => 'formations.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'formations.json' => $roster,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1);

    $updated = $roster;
    $updated[0]['name'] = 'Arracourt Revised';
    file_put_contents($dir.'/formations.json', json_encode($updated));

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'formation-arracourt')->firstOrFail()->name)->toBe('Arracourt Revised');

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing formations file warns and continues without aborting unrelated content', function () use ($simpleGameRules): void {
    $vehicles = [['id' => '2001', 'name' => 'PzKpfw IB', 'nation' => 'german', 'type' => 'Tt']];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Formations Game',
            'slug' => 'missing-formations-game',
            'modules' => [
                [
                    'type' => 'core',
                    'name' => 'Core',
                    'slug' => 'core',
                    'path' => 'rules.json',
                    'index' => 'idx.json',
                    'formations' => 'nonexistent_formations.json',
                    'vehicles' => 'vehicles.json',
                ],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'vehicles.json' => $vehicles,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Formations file not found')
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', 'formation')->count())->toBe(0)
        ->and(GameDatum::query()->where('type', 'vehicle')->count())->toBe(1)
        ->and(Rule::query()->count())->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('sop on the core module is imported and takes its name from the source title', function () use ($simpleGameRules, $portableSop): void {
    $sop = $portableSop;

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'SOP Game',
            'slug' => 'sop-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'sop' => 'sop.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'sop.json' => $sop,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 sop');

    expect(GameDatum::query()->where('type', 'sop')->count())->toBe(1);
    expect(GameDatum::query()->where('slug', 'sop-asop')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'sop-asop')->first();
    expect($datum->name)->toBe('Portable Sequence of Play');
    expect($datum->content['title'])->toBe('Portable Sequence of Play');
    expect($datum->content['id'])->toBe('asop');

    GameImportTestHelpers::removeGameDir($dir);
});

test('sop import falls back to a generic name when the source title is absent', function () use ($simpleGameRules, $portableSop): void {
    $sop = [...$portableSop, 'title' => ''];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Untitled SOP Game',
            'slug' => 'untitled-sop-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'sop' => 'sop.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'sop.json' => $sop,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 sop');

    $datum = GameDatum::query()->where('slug', 'sop-asop')->first();
    expect($datum->name)->toBe('Sequence of Play');

    GameImportTestHelpers::removeGameDir($dir);
});

test('--fresh flag deletes and reimports sop', function () use ($simpleGameRules, $portableSop): void {
    $sop = [...$portableSop, 'title' => 'Fresh Sequence of Play'];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'SOP Fresh Game',
            'slug' => 'sop-fresh-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'sop' => 'sop.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'sop.json' => $sop,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'sop')->count())->toBe(1);

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'sop')->count())->toBe(1);

    GameImportTestHelpers::removeGameDir($dir);
});

test('tables on the core module are imported', function () use ($simpleGameRules): void {
    $tables = [
        ['slug' => 'ift', 'name' => 'Infantry Fire Table', 'content' => importPortableTableContent()],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Tables Game',
            'slug' => 'tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1);
    expect(GameDatum::query()->where('slug', 'ift')->exists())->toBeTrue();

    $datum = GameDatum::query()->where('slug', 'ift')->first();
    expect($datum->name)->toBe('Infantry Fire Table');
    expect($datum->content['title'])->toBe('Portable Table');

    GameImportTestHelpers::removeGameDir($dir);
});

test('a compiled Ambush table imports through import:game', function () use ($simpleGameRules): void {
    $tables = resolve(TableSourceCompiler::class)->compilePath(
        base_path('resources/tables/asl/ambush.yaml'),
    );

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Ambush Tables Game',
            'slug' => 'ambush-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('type', 'table')->where('slug', 'ambush')->firstOrFail();

    expect($datum->name)->toBe('A11.4 Ambush')
        ->and($datum->content['title'])->toBe('A11.4 Ambush')
        ->and($datum->content['blocks'][0]['kind'])->toBe('modifier_list')
        ->and($datum->content['blocks'][0]['entries'])->toHaveCount(10);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a compiled IFT table imports through import:game', function () use ($simpleGameRules): void {
    $tables = resolve(TableSourceCompiler::class)->compilePath(
        base_path('resources/tables/asl/ift.yaml'),
    );

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'IFT Tables Game',
            'slug' => 'ift-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])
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

    GameImportTestHelpers::removeGameDir($dir);
});

test('table import accepts nested table JSON without nested validation', function () use ($simpleGameRules): void {
    $content = [
        'title' => 'Trusted Table',
        'notes' => [['id' => 'Bad_ID', 'text' => 'See {{L:}}']],
        'contexts' => [[
            'id' => 'range-band',
            'label' => 'Range',
            'type' => 'choice',
            'choices' => [
                ['value' => 'Band_A', 'label' => 'A', 'min' => 0, 'max' => 6],
                ['value' => 'band-b', 'label' => 'B', 'min' => 8, 'max' => 12],
            ],
        ]],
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
                'picker' => ['type' => 'fixed', 'value' => '1'],
            ]],
        ]],
    ];

    $tables = [
        ['slug' => 'trusted-table', 'name' => 'Trusted Table', 'content' => $content],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Trusted Tables Game',
            'slug' => 'trusted-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('type', 'table')->where('slug', 'trusted-table')->firstOrFail();

    expect($datum->name)->toBe('Trusted Table')
        ->and($datum->content)->toBe($content);

    GameImportTestHelpers::removeGameDir($dir);
});

test('table rows without an array content fail the import transaction', function (array $row) use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Malformed Tables Game',
            'slug' => 'malformed-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => [$row],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertFailed()
        ->expectsOutputToContain('Invalid table "broken-table": content must be an array.');

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(0)
        ->and(System::query()->where('slug', 'malformed-tables-game')->exists())->toBeFalse();

    GameImportTestHelpers::removeGameDir($dir);
})->with([
    'missing content' => [['slug' => 'broken-table', 'name' => 'Broken Table']],
    'non-array content' => [['slug' => 'broken-table', 'name' => 'Broken Table', 'content' => 'not an array']],
]);

test('--fresh flag deletes and reimports tables', function () use ($simpleGameRules): void {
    $tables = [
        ['slug' => 'ift', 'name' => 'Infantry Fire Table', 'content' => importPortableTableContent()],
    ];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Fresh Tables Game',
            'slug' => 'fresh-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'tables.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
            'tables.json' => $tables,
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1);

    artisan('import:game', ['path' => $dir, '--fresh' => true])->assertSuccessful();
    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1);

    GameImportTestHelpers::removeGameDir($dir);
});

test('missing tables file warns and continues without aborting', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Missing Tables Game',
            'slug' => 'missing-tables-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json', 'tables' => 'nonexistent.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping');

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(0);
    expect(Rule::query()->count())->toBe(3);

    GameImportTestHelpers::removeGameDir($dir);
});

test('a non-core module imports its own vehicles, ordnance, sop, and tables', function () use ($portableSop): void {
    $coreSop = [...$portableSop, 'title' => 'Core Sequence of Play'];
    $expSop = [...$portableSop, 'title' => 'Expansion Sequence of Play'];

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Expansion Data Game',
            'slug' => 'expansion-data-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Series Rules', 'slug' => 'bcs', 'path' => 'core.json', 'sop' => 'core_sop.json'],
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
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'core_sop.json' => $coreSop,
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
            'exp_vehicles.json' => [['id' => '2001', 'name' => 'M4 Sherman', 'nation' => 'us', 'type' => 'Tt']],
            'exp_ordnance.json' => [['id' => '1001', 'name' => '57mm AT Gun', 'nation' => 'us', 'type' => 'AT']],
            'exp_sop.json' => $expSop,
            'exp_tables.json' => [['slug' => 'exp-table', 'name' => 'Expansion Table', 'content' => importPortableTableContent()]],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'expansion-data-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'bcs')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();

    expect(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'vehicle')->where('slug', 'vehicle-2001')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'ordnance')->where('slug', 'ordnance-1001')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'sop')->where('name', 'Expansion Sequence of Play')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($arracourt)->where('type', 'table')->where('slug', 'exp-table')->exists())->toBeTrue()
        ->and(GameDatum::query()->whereBelongsTo($core)->where('type', 'sop')->where('name', 'Core Sequence of Play')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('a module that declares only game data is created without rules or an index', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Data Only Module Game',
            'slug' => 'data-only-module-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json'],
                ['type' => 'module', 'name' => 'Tables Only', 'slug' => 'tables-only', 'tables' => 'tables.json'],
            ],
        ],
        [
            'core.json' => [['number' => '1', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'tables.json' => [['slug' => 'only-table', 'name' => 'Only Table', 'content' => importPortableTableContent()]],
        ]
    );

    artisan('import:game', ['path' => $dir])->assertSuccessful();

    $system = System::query()->where('slug', 'data-only-module-game')->firstOrFail();
    $tablesOnly = Module::query()->where('system_id', $system->id)->where('slug', 'tables-only')->firstOrFail();

    expect($tablesOnly->is_core)->toBeFalse()
        ->and($tablesOnly->rules()->count())->toBe(0)
        ->and(GameDatum::query()->whereBelongsTo($tablesOnly)->where('type', 'table')->where('slug', 'only-table')->exists())->toBeTrue();

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version releases module-scoped index entries with intact Rule links', function (): void {
    $user = User::factory()->create(['email' => 'module-index-releaser@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Module Index Release Game',
            'slug' => 'module-index-release-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'core.json', 'index' => 'idx.json'],
                ['type' => 'module', 'name' => 'Arracourt', 'slug' => 'arracourt', 'path' => 'exp.json', 'index' => 'exp_idx.json'],
            ],
        ],
        [
            'core.json' => [['number' => 'A', 'title' => 'Core Rule', 'content' => null, 'children' => []]],
            'exp.json' => [['number' => 'E.1', 'title' => 'Expansion Rule', 'content' => null, 'children' => []]],
            'idx.json' => [
                ['term' => 'Core Term', 'definition' => 'Core entry.', 'notes' => null, 'links' => ['A'], 'references' => [], 'children' => []],
            ],
            'exp_idx.json' => [
                ['term' => 'Arracourt', 'definition' => 'A battle in Lorraine.', 'notes' => null, 'links' => ['E.1'], 'references' => [], 'children' => []],
            ],
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'module-index-releaser@example.com',
        '--create-version' => '2.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'module-index-release-game')->firstOrFail();
    $core = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $arracourt = Module::query()->where('system_id', $system->id)->where('slug', 'arracourt')->firstOrFail();
    $coreVersion = ModuleVersion::query()->where('module_id', $core->id)->firstOrFail();
    $arracourtVersion = ModuleVersion::query()->where('module_id', $arracourt->id)->firstOrFail();

    actingAs($user);

    getJson(sprintf(
        '/api/systems/%s/modules/%s/versions/%s/index',
        $system->id,
        $arracourt->id,
        $arracourtVersion->id,
    ))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonFragment([
            'term' => 'Arracourt',
            'module_id' => $arracourt->id,
            'relations' => ['rule_refs' => ['E.1']],
        ]);

    getJson(sprintf(
        '/api/systems/%s/modules/%s/versions/%s/index',
        $system->id,
        $core->id,
        $coreVersion->id,
    ))
        ->assertSuccessful()
        ->assertJsonCount(1)
        ->assertJsonFragment(['term' => 'Core Term', 'module_id' => $core->id]);

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version releases an existing module with pending draft changes', function () use ($simpleGameRules, $simpleGameIndex): void {
    $user = User::factory()->create(['email' => 'reimport-releaser@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Reimport Release Game',
            'slug' => 'reimport-release-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'reimport-releaser@example.com',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'reimport-release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $rule = $module->rules()->firstOrFail();

    $module->increment('draft_revision');
    ModuleDraftChange::factory()->for($module)->create([
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'reimport-releaser@example.com',
        '--fresh' => true,
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $version = ModuleVersion::query()
        ->where('module_id', $module->id)
        ->where('version_string', '1.0')
        ->firstOrFail();

    expect(ModuleDraftChange::query()->where('module_version_id', $version->id)->count())->toBe(1);

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version groups pending semantic changes into one release note per entity', function () use ($simpleGameRules, $simpleGameIndex): void {
    $user = User::factory()->create(['email' => 'grouped-releaser@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Grouped Release Game',
            'slug' => 'grouped-release-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'grouped-releaser@example.com',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'grouped-release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $rule = $module->rules()->firstOrFail();
    $indexEntry = $module->indexEntries()->firstOrFail();

    $publishedVersion = ModuleVersion::factory()->for($module)->released()->create(['version_string' => '0.9']);

    foreach ([
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'rule', 'entity_id' => $rule->id, 'classification' => DraftChangeClassification::Typo],
        ['entity_type' => 'index_entry', 'entity_id' => $indexEntry->id, 'classification' => DraftChangeClassification::Semantic],
        ['entity_type' => 'index_entry', 'entity_id' => $indexEntry->id, 'classification' => DraftChangeClassification::Semantic],
    ] as $change) {
        ModuleDraftChange::factory()->for($module)->create([
            ...$change,
            'changed_by' => $user->id,
        ]);
    }

    ModuleDraftChange::factory()->for($module)->create([
        'module_version_id' => $publishedVersion->id,
        'entity_type' => 'index_entry',
        'entity_id' => $indexEntry->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    artisan('import:game', [
        'path' => $dir,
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

    GameImportTestHelpers::removeGameDir($dir);
});

test('--fresh-with-versions deletes releases and pending drafts before reimporting', function () use ($simpleGameRules, $simpleGameIndex): void {
    $user = User::factory()->create(['email' => 'fresh-with-versions@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Fresh With Versions Game',
            'slug' => 'fresh-with-versions-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'fresh-with-versions@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'fresh-with-versions-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->where('slug', 'core')->firstOrFail();
    $oldVersion = ModuleVersion::query()->where('module_id', $module->id)->firstOrFail();
    $rule = $module->rules()->firstOrFail();

    $module->increment('draft_revision');
    ModuleDraftChange::factory()->for($module)->create([
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
        'changed_by' => $user->id,
    ]);

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'fresh-with-versions@example.com',
        '--fresh-with-versions' => true,
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $newVersion = ModuleVersion::query()->where('module_id', $module->id)->firstOrFail();

    expect(ModuleVersion::query()->whereKey($oldVersion->id)->exists())->toBeFalse();
    expect($newVersion->id)->not->toBe($oldVersion->id);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
    expect($module->fresh()->draft_revision)->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version refuses an existing version string before releasing anything', function () use ($simpleGameRules, $simpleGameIndex): void {
    User::factory()->create(['email' => 'duplicate-version@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Duplicate Version Game',
            'slug' => 'duplicate-version-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'duplicate-version@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $versionCount = ModuleVersion::query()->count();

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'duplicate-version@example.com',
        '--fresh' => true,
        '--create-version' => '1.0',
    ])
        ->assertFailed()
        ->expectsOutputToContain('already exists');

    expect(ModuleVersion::query()->count())->toBe($versionCount);

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version=1.0 releases every module with snapshots', function () use ($simpleGameRules, $simpleGameIndex): void {
    $user = User::factory()->create(['email' => 'releaser@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Release Game',
            'slug' => 'release-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'releaser@example.com',
        '--create-version' => '1.0',
    ])->assertSuccessful();

    $system = System::query()->where('slug', 'release-game')->firstOrFail();
    $module = Module::query()->where('system_id', $system->id)->firstOrFail();

    expect(ModuleVersion::query()->count())->toBe(1);
    $version = ModuleVersion::query()->where('module_id', $module->id)->first();
    expect($version)->not->toBeNull();
    expect($version->version_string)->toBe('1.0');
    expect($version->released_at)->not->toBeNull();
    expect($version->released_by)->toBe($user->id);

    expect(RuleVersion::query()->where('module_version_id', $version->id)->count())->toBe(3);
    expect(IndexEntryVersion::query()->where('module_version_id', $version->id)->count())->toBe(2);

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version without a value defaults to "0.1"', function () use ($simpleGameRules, $simpleGameIndex): void {
    $user = User::factory()->create(['email' => 'default-version@example.com']);

    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Default Version Game',
            'slug' => 'default-version-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => $simpleGameIndex,
        ]
    );

    artisan('import:game', [
        'path' => $dir,
        '--user' => 'default-version@example.com',
        '--create-version' => true,
    ])->assertSuccessful();

    expect(ModuleVersion::query()->count())->toBe(1);
    expect(ModuleVersion::query()->first()->version_string)->toBe('0.1');

    GameImportTestHelpers::removeGameDir($dir);
});

test('--create-version without a valid user warns and skips the release', function () use ($simpleGameRules): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'No User Release Game',
            'slug' => 'no-user-release-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => $simpleGameRules,
            'idx.json' => [],
        ]
    );

    artisan('import:game', ['path' => $dir, '--create-version' => '1.0'])
        ->assertSuccessful()
        ->expectsOutputToContain('skipping version creation');

    expect(ModuleVersion::query()->count())->toBe(0);

    GameImportTestHelpers::removeGameDir($dir);
});
