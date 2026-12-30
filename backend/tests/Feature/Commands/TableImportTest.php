<?php

declare(strict_types=1);

use App\Data\GameImportOptions;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Services\Import\GameImporter;
use App\Services\TableContentValidator;
use Tests\Support\GameImportFixture;
use Tests\Support\GameImportFixtures;
use Tests\Support\RecordingImportReporter;

/**
 * @param  array<string, mixed>  $options
 */
function failingTableImportMessage(GameImportFixture $game, array $options = []): string
{
    $reporter = new RecordingImportReporter();
    $success = resolve(GameImporter::class)->execute(
        $game->path(),
        new GameImportOptions(...$options),
        $reporter,
    );

    expect($success)->toBeFalse();

    return implode("\n", $reporter->messages);
}

/**
 * @return array<string, mixed>
 */
function validBasicTableContent(): array
{
    return [
        'title' => 'Valid Basic Table',
        'notes' => [
            ['id' => 'night', 'marker' => '†', 'text' => 'Night check.', 'style' => 'orange'],
        ],
        'buckets' => [
            ['id' => 'drm', 'label' => 'DRM', 'type' => 'additive'],
            ['id' => 'fp', 'label' => 'FP', 'type' => 'multiplicative'],
        ],
        'blocks' => [
            [
                'id' => 'modifiers',
                'kind' => 'modifier_list',
                'title' => 'Modifiers',
                'columns' => [
                    ['field' => 'value', 'label' => 'DRM'],
                    ['field' => 'label', 'label' => 'Cause'],
                ],
                'entries' => [
                    ['id' => 'passive', 'label' => 'Passive', 'value' => '+x'],
                    ['id' => 'literal-add', 'label' => 'Literal add', 'value' => '+2', 'bucket' => 'drm', 'amount' => 2],
                    ['id' => 'literal-subtract', 'label' => 'Literal subtract', 'value' => '-1', 'bucket' => 'drm', 'amount' => -1],
                    ['id' => 'manual-add', 'label' => 'Manual add', 'value' => '+x', 'bucket' => 'drm', 'manual' => true],
                    ['id' => 'half', 'label' => 'Half', 'value' => '×1/2', 'bucket' => 'fp', 'factor' => ['numerator' => 1, 'denominator' => 2]],
                    ['id' => 'double', 'label' => 'Double', 'value' => '×2', 'bucket' => 'fp', 'factor' => ['numerator' => 4, 'denominator' => 2]],
                    ['id' => 'styled', 'label' => 'Styled {{L:core:1.2#Rules}}', 'value' => '{{A:FP}}', 'refs' => ['night'], 'style' => 'red'],
                ],
            ],
            [
                'id' => 'grid',
                'kind' => 'grid',
                'title' => 'Grid',
                'columns' => ['col-a', 'col-b', 'col-c'],
                'header' => [
                    [
                        'id' => 'header-1',
                        'label' => '',
                        'cells' => [
                            ['col' => 'col-a', 'value' => 'Group', 'span' => 2, 'style' => 'blue', 'refs' => ['night']],
                            ['col' => 'col-c', 'value' => 3],
                        ],
                    ],
                    [
                        'id' => 'header-2',
                        'label' => 'DR',
                        'cells' => [
                            ['col' => 'col-a', 'value' => 1],
                            ['col' => 'col-b', 'value' => 2],
                            ['col' => 'col-c', 'value' => 3],
                        ],
                    ],
                ],
                'rows' => [
                    [
                        'id' => 'row-1',
                        'label' => '≤0',
                        'refs' => ['night'],
                        'style' => 'orange',
                        'cells' => [
                            'plain',
                            ['value' => 2, 'style' => 'green', 'refs' => ['night']],
                            ['parts' => [
                                ['key' => 'black', 'value' => 1],
                                ['key' => 'red', 'value' => 2, 'style' => 'red', 'refs' => ['night']],
                            ]],
                        ],
                    ],
                    [
                        'id' => 'row-2',
                        'label' => '1',
                        'cells' => ['', 1.5, -2],
                    ],
                ],
            ],
        ],
    ];
}

/**
 * @param  array<string, mixed>  $table
 */
function tableImportFailureMessageForTable(array $table): string
{
    $game = GameImportFixture::coreGame(
        'Table Schema Game',
        'table-schema-game',
        ['tables/table.json' => $table],
        ['tables' => 'tables'],
    );

    return failingTableImportMessage($game);
}

/**
 * @param  array<mixed>  $content
 */
function tableImportFailureMessageForContent(array $content): string
{
    return tableImportFailureMessageForTable([
        'slug' => 'portable',
        'name' => 'Portable Table',
        'content' => $content,
    ]);
}

function rawTableImportFailureMessage(string $raw): string
{
    $game = GameImportFixture::coreGame(
        'Raw Table Schema Game',
        'raw-table-schema-game',
        [],
        ['tables' => 'tables'],
    );
    $game->writeRaw('tables/table.json', $raw);

    return failingTableImportMessage($game);
}

test('import reads every json file directly inside the tables folder in sorted filename order', function (): void {
    $game = GameImportFixture::coreGame(
        'Tables Folder Game',
        'tables-folder-game',
        [
            'tables/zeta.json' => GameImportFixtures::table('alpha', 'Alpha Table'),
            'tables/alpha.json' => GameImportFixtures::table('zeta', 'Zeta Table'),
            'tables/nested/ignored.json' => GameImportFixtures::table('nested', 'Nested Table'),
            'tables/notes.txt' => ['ignored' => true],
        ],
        ['tables' => 'tables'],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 2 tables');

    $slugs = GameDatum::query()
        ->where('type', 'table')
        ->orderBy('id')
        ->pluck('slug')
        ->all();

    expect($slugs)->toBe(['zeta', 'alpha'])
        ->and(GameDatum::query()->where('slug', 'nested')->exists())->toBeFalse();

    $datum = GameDatum::query()->where('slug', 'alpha')->firstOrFail();
    expect($datum->name)->toBe('Alpha Table')
        ->and($datum->content)->toBe(GameImportFixtures::portableTableContent());
});

test('missing tables folder fails the import and rolls back', function (): void {
    $game = GameImportFixture::coreGame(
        'Missing Tables Folder Game',
        'missing-tables-folder-game',
        [],
        ['tables' => 'missing-tables'],
    );

    $message = failingTableImportMessage($game);

    expect($message)->toContain('Tables folder not found')
        ->and($message)->toContain('missing-tables')
        ->and(System::query()->where('slug', 'missing-tables-folder-game')->exists())->toBeFalse()
        ->and(Module::query()->count())->toBe(0)
        ->and(Rule::query()->count())->toBe(0)
        ->and(GameDatum::query()->count())->toBe(0);
});

test('empty tables folder fails the import with a clear error', function (mixed $contents): void {
    $game = GameImportFixture::coreGame(
        'Empty Tables Folder Game',
        'empty-tables-folder-game',
        [],
        ['tables' => 'tables'],
    );
    mkdir($game->filePath('tables'), 0o755, true);

    if ($contents === 'nested') {
        $game->writeJson('tables/nested/ignored.json', GameImportFixtures::table());
    } elseif ($contents === 'non-json') {
        $game->writeRaw('tables/notes.txt', '{}');
    }

    $game->import()
        ->assertFailed()
        ->expectsOutputToContain('No table JSON files found in tables folder');

    expect(System::query()->where('slug', 'empty-tables-folder-game')->exists())->toBeFalse();
})->with([
    'empty directory' => ['empty'],
    'nested json only' => ['nested'],
    'non-json file only' => ['non-json'],
]);

test('duplicate table slugs across the folder fail the import and report both files', function (): void {
    $game = GameImportFixture::coreGame(
        'Duplicate Table Slug Game',
        'duplicate-table-slug-game',
        [
            'tables/a.json' => GameImportFixtures::table('duplicate', 'First'),
            'tables/b.json' => GameImportFixtures::table('duplicate', 'Second'),
        ],
        ['tables' => 'tables'],
    );

    $message = failingTableImportMessage($game);

    expect($message)->toContain('tables/a.json')
        ->and($message)->toContain('tables/b.json')
        ->and($message)->toContain('table "duplicate"')
        ->and($message)->toContain('slug duplicates "duplicate"')
        ->and(System::query()->where('slug', 'duplicate-table-slug-game')->exists())->toBeFalse();
});

test('malformed table json fails the import with the file path', function (): void {
    $game = GameImportFixture::coreGame(
        'Malformed Table Json Game',
        'malformed-table-json-game',
        [],
        ['tables' => 'tables'],
    );
    $game->writeRaw('tables/broken.json', '{not json');

    $message = failingTableImportMessage($game);

    expect($message)->toContain('tables/broken.json')
        ->and($message)->toContain('table must be an object')
        ->and(System::query()->where('slug', 'malformed-table-json-game')->exists())->toBeFalse();
});

test('--fresh deletes and reimports tables from the folder', function (): void {
    $game = GameImportFixture::coreGame(
        'Fresh Tables Folder Game',
        'fresh-tables-folder-game',
        ['tables/ift.json' => GameImportFixtures::table('ift', 'Original IFT')],
        ['tables' => 'tables'],
    );

    $game->import()->assertSuccessful();
    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1);

    $game->writeJson('tables/ift.json', GameImportFixtures::table('ift', 'Revised IFT'));

    $game->import(['--fresh' => true])->assertSuccessful();

    expect(GameDatum::query()->where('type', 'table')->count())->toBe(1)
        ->and(GameDatum::query()->where('slug', 'ift')->firstOrFail()->name)->toBe('Revised IFT');
});

test('a fresh import failure rolls back table deletions and other module changes', function (): void {
    $game = GameImportFixture::create(
        'Fresh Rollback Tables Game',
        'fresh-rollback-tables-game',
        [
            GameImportFixtures::coreModule(['tables' => 'tables']),
            [
                'type' => 'module',
                'name' => 'Expansion',
                'slug' => 'exp',
                'path' => 'exp.json',
                'tables' => 'exp_tables',
            ],
        ],
        [
            'rules.json' => GameImportFixtures::simpleRules(),
            'idx.json' => [],
            'tables/ift.json' => GameImportFixtures::table('ift', 'Original IFT'),
            'exp.json' => [GameImportFixtures::rule('E.1', ['title' => 'Expansion Rule'])],
            'exp_tables/exp-table.json' => GameImportFixtures::table('exp-table', 'Original Expansion Table'),
        ],
    );

    $game->import()->assertSuccessful();

    $game->writeJson('tables/ift.json', GameImportFixtures::table('ift', 'Changed IFT'));
    $game->writeJson('exp_tables/exp-table.json', [
        ...GameImportFixtures::table('exp-table', 'Invalid Expansion Table'),
        'content' => ['title' => 'Missing Required Keys'],
    ]);

    $message = failingTableImportMessage($game, ['fresh' => true]);

    expect($message)->toContain('Invalid table schema')
        ->and($message)->toContain('table "exp-table"')
        ->and(GameDatum::query()->where('slug', 'ift')->firstOrFail()->name)->toBe('Original IFT')
        ->and(GameDatum::query()->where('slug', 'exp-table')->firstOrFail()->name)->toBe('Original Expansion Table')
        ->and(GameDatum::query()->where('type', 'table')->count())->toBe(2)
        ->and(Module::query()->where('slug', 'exp')->firstOrFail()->rules()->count())->toBe(1);
});

test('accepts and preserves a complete valid Basic Table schema', function (): void {
    $content = validBasicTableContent();
    $game = GameImportFixture::coreGame(
        'Valid Schema Game',
        'valid-schema-game',
        ['tables/portable.json' => GameImportFixtures::table('portable', 'Portable Table', $content)],
        ['tables' => 'tables', 'index' => null],
    );

    $game->import()
        ->assertSuccessful()
        ->expectsOutputToContain('Imported 1 tables');

    $datum = GameDatum::query()->where('slug', 'portable')->firstOrFail();

    expect($datum->name)->toBe('Portable Table')
        ->and($datum->content)->toBe($content);
});

test('accepts a passive table with empty notes and buckets', function (): void {
    $content = [
        'title' => 'Passive Table',
        'notes' => [],
        'buckets' => [],
        'blocks' => [[
            'id' => 'drm',
            'kind' => 'modifier_list',
            'title' => 'Modifiers',
            'columns' => [
                ['field' => 'label', 'label' => 'Modifier'],
                ['field' => 'value', 'label' => 'Value'],
            ],
            'entries' => [
                ['id' => 'one', 'label' => 'One', 'value' => '+1'],
            ],
        ]],
    ];

    $game = GameImportFixture::coreGame(
        'Passive Schema Game',
        'passive-schema-game',
        ['tables/passive.json' => GameImportFixtures::table('passive', 'Passive', $content)],
        ['tables' => 'tables'],
    );

    $game->import()->assertSuccessful();

    expect(GameDatum::query()->where('slug', 'passive')->firstOrFail()->content)->toBe($content);
});

test('validator errors and assertValid work independently', function (): void {
    $validator = new TableContentValidator();

    expect($validator->errors('not a table'))->toBe(['must be an object']);

    $validator->assertValid(validBasicTableContent());

    expect(fn () => $validator->assertValid(['title' => '']))
        ->toThrow(DomainException::class, 'Invalid table content:');
});

test('rejects invalid table envelopes with file path, table slug, and field path', function (string $raw, string $expected): void {
    $message = rawTableImportFailureMessage($raw);

    expect($message)->toContain('Invalid table schema in')
        ->and($message)->toContain('tables/table.json')
        ->and($message)->toContain($expected);
})->with([
    'empty array root' => ['[]', 'slug is required'],
    'non-empty list root' => ['[1, 2]', 'table must be an object'],
    'scalar root' => ['"bad"', 'table must be an object'],
    'unknown key' => [json_encode(['slug' => 'portable', 'name' => 'Portable', 'content' => validBasicTableContent(), 'extra' => true]), 'extra is not a recognized key'],
    'legacy contexts' => [json_encode(['slug' => 'portable', 'name' => 'Portable', 'content' => [...validBasicTableContent(), 'contexts' => []]]), 'content.contexts is not a recognized key'],
    'missing slug' => [json_encode(['name' => 'Portable', 'content' => validBasicTableContent()]), 'slug is required'],
    'invalid slug' => [json_encode(['slug' => 'Bad Slug', 'name' => 'Portable', 'content' => validBasicTableContent()]), 'slug must be a kebab-case id'],
    'missing name' => [json_encode(['slug' => 'portable', 'content' => validBasicTableContent()]), 'name is required'],
    'empty name' => [json_encode(['slug' => 'portable', 'name' => '', 'content' => validBasicTableContent()]), 'name must be a non-empty string'],
    'non-string name' => [json_encode(['slug' => 'portable', 'name' => 5, 'content' => validBasicTableContent()]), 'name must be a non-empty string'],
    'missing content' => [json_encode(['slug' => 'portable', 'name' => 'Portable']), 'content is required'],
    'non-object content' => [json_encode(['slug' => 'portable', 'name' => 'Portable', 'content' => 'bad']), 'content must be an object'],
]);

test('rejects malformed document fields and unknown content keys', function (): void {
    $message = tableImportFailureMessageForContent([
        'title' => '',
        'notes' => 'bad',
        'buckets' => 'bad',
        'blocks' => [],
        'extra' => true,
    ]);

    expect($message)->toContain('content.blocks must contain at least one block')
        ->and($message)->toContain('content.buckets must be a list')
        ->and($message)->toContain('content.extra is not a recognized key')
        ->and($message)->toContain('content.notes must be a list')
        ->and($message)->toContain('content.title must be a non-empty string');

    $message = tableImportFailureMessageForContent([]);

    expect($message)->toContain('content.title is required')
        ->and($message)->toContain('content.notes is required')
        ->and($message)->toContain('content.buckets is required')
        ->and($message)->toContain('content.blocks is required');
});

test('rejects malformed notes and note token errors', function (string $notes, string $expected): void {
    $content = validBasicTableContent();
    /** @var array<mixed> $decoded */
    $decoded = json_decode($notes, true);
    $content['notes'] = $decoded;

    expect(tableImportFailureMessageForContent($content))->toContain($expected);
})->with([
    'not a list' => ['{"id":"a"}', 'content.notes must be a list'],
    'not an object' => [json_encode(['bad']), 'content.notes[0] must be an object'],
    'missing id' => [json_encode([['text' => 'Note']]), 'content.notes[0].id is required'],
    'unknown key' => [json_encode([['id' => 'a', 'text' => 'Note', 'bad' => true]]), 'content.notes[0].bad is not a recognized key'],
    'invalid id' => [json_encode([['id' => 'Bad_ID', 'text' => 'Note']]), 'content.notes[0].id must be a kebab-case id'],
    'duplicate id' => [json_encode([['id' => 'a', 'text' => 'One'], ['id' => 'a', 'text' => 'Two']]), 'content.notes[1].id duplicates "a"'],
    'missing marker and text' => [json_encode([['id' => 'a']]), 'content.notes[0] must define marker or text'],
    'bad marker' => [json_encode([['id' => 'a', 'marker' => '']]), 'content.notes[0].marker must be a non-empty string'],
    'bad text' => [json_encode([['id' => 'a', 'text' => 5]]), 'content.notes[0].text must be a non-empty string'],
    'bad style' => [json_encode([['id' => 'a', 'text' => 'Note', 'style' => 'plaid']]), 'content.notes[0].style must be one of'],
    'broken rule token' => [json_encode([['id' => 'a', 'text' => 'See {{L:}}']]), 'content.notes[0].text contains a malformed rule token'],
]);

test('rejects malformed buckets and bucket declarations', function (mixed $buckets, string $expected): void {
    $content = validBasicTableContent();
    /** @var array<mixed> $content */
    $content = [...$content, 'buckets' => $buckets];

    expect(tableImportFailureMessageForContent($content))->toContain($expected);
})->with([
    'not a list' => ['bad', 'content.buckets must be a list'],
    'item not an object' => [['bad'], 'content.buckets[0] must be an object'],
    'missing id' => [[['label' => 'DRM', 'type' => 'additive']], 'content.buckets[0].id is required'],
    'missing label' => [[['id' => 'drm', 'type' => 'additive']], 'content.buckets[0].label is required'],
    'missing type' => [[['id' => 'drm', 'label' => 'DRM']], 'content.buckets[0].type is required'],
    'unknown key' => [[['id' => 'drm', 'label' => 'DRM', 'type' => 'additive', 'extra' => true]], 'content.buckets[0].extra is not a recognized key'],
    'invalid id' => [[['id' => 'Bad', 'label' => 'DRM', 'type' => 'additive']], 'content.buckets[0].id must be a kebab-case id'],
    'duplicate id' => [[
        ['id' => 'drm', 'label' => 'DRM', 'type' => 'additive'],
        ['id' => 'drm', 'label' => 'Again', 'type' => 'additive'],
    ], 'content.buckets[1].id duplicates "drm"'],
    'empty label' => [[['id' => 'drm', 'label' => '', 'type' => 'additive']], 'content.buckets[0].label must be a non-empty string'],
    'invalid type' => [[['id' => 'drm', 'label' => 'DRM', 'type' => 'subtractive']], 'content.buckets[0].type must be "additive" or "multiplicative"'],
    'non-string type' => [[['id' => 'drm', 'label' => 'DRM', 'type' => 1]], 'content.buckets[0].type must be "additive" or "multiplicative"'],
]);

test('rejects malformed blocks and unknown block kinds', function (): void {
    $base = validBasicTableContent();

    expect(tableImportFailureMessageForContent([...$base, 'blocks' => 'bad']))->toContain('content.blocks must be a list');

    $message = tableImportFailureMessageForContent([
        ...$base,
        'blocks' => [
            'bad',
            ['id' => 'Bad', 'kind' => 'modifier_list', 'title' => 'T', 'columns' => [], 'entries' => []],
            ['id' => 'no-kind', 'title' => 'T'],
            ['id' => 'block', 'kind' => 'chart'],
            ['id' => 'block', 'kind' => 'modifier_list', 'title' => 'T', 'columns' => [], 'entries' => [], 'extra' => true],
            ['id' => 'grid', 'kind' => 'grid', 'title' => 'T', 'columns' => 'bad', 'header' => [], 'rows' => []],
        ],
    ]);

    expect($message)->toContain('content.blocks[0] must be an object')
        ->and($message)->toContain('content.blocks[1].id must be a kebab-case id')
        ->and($message)->toContain('content.blocks[2].kind is required')
        ->and($message)->toContain('content.blocks[3].kind must be "modifier_list" or "grid"')
        ->and($message)->toContain('content.blocks[4].id duplicates "block"')
        ->and($message)->toContain('content.blocks[4].extra is not a recognized key')
        ->and($message)->toContain('content.blocks[5].columns must be a non-empty list of column ids');
});

test('rejects malformed modifier list columns and entries with missing keys', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['columns'][0] = 'bad';
    $content['blocks'][0]['entries'][0] = ['id' => 'one', 'label' => 'One'];
    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[0].columns[0] must be an object')
        ->and($errors)->toContain('content.blocks[0].entries[0].value is required');
});

test('rejects malformed modifier lists', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => ''],
        ['field' => 'other', 'label' => 'Cause'],
        ['field' => 'value', 'label' => 'Duplicate'],
    ];
    $content['blocks'][0]['entries'] = [
        'bad',
        ['id' => 'Bad', 'label' => '', 'value' => '', 'refs' => ['missing'], 'style' => 'plaid', 'picker' => ['type' => 'fixed']],
        ['id' => 'ok', 'label' => 'See {{X:nope}}', 'value' => true],
        ['id' => 'ok', 'label' => 'Dup', 'value' => 1.5, 'refs' => 'bad'],
        ['id' => 'third', 'label' => 'Bad token', 'value' => '{{L:core:1.2-}}', 'refs' => ['night', 'night', 'Bad']],
    ];

    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[0].columns must contain exactly two columns')
        ->and($errors)->toContain('content.blocks[0].columns[0].label must be a non-empty string')
        ->and($errors)->toContain('content.blocks[0].columns[1].field must be "label" or "value"')
        ->and($errors)->toContain('content.blocks[0].columns[2].field duplicates "value"')
        ->and($errors)->toContain('content.blocks[0].entries[0] must be an object')
        ->and($errors)->toContain('content.blocks[0].entries[1].id must be a kebab-case id')
        ->and($errors)->toContain('content.blocks[0].entries[1].label must be a non-empty string')
        ->and($errors)->toContain('content.blocks[0].entries[1].value must be a non-empty string or number')
        ->and($errors)->toContain('content.blocks[0].entries[1].picker is not a recognized key')
        ->and($errors)->toContain('content.blocks[0].entries[1].refs[0] references unknown note "missing"')
        ->and($errors)->toContain('content.blocks[0].entries[1].style must be one of')
        ->and($errors)->toContain('content.blocks[0].entries[2].label contains an unsupported token prefix')
        ->and($errors)->toContain('content.blocks[0].entries[2].value must be a non-empty string or number')
        ->and($errors)->toContain('content.blocks[0].entries[3].id duplicates "ok"')
        ->and($errors)->toContain('content.blocks[0].entries[3].refs must be a list of note ids')
        ->and($errors)->toContain('content.blocks[0].entries[4].value contains a malformed rule token')
        ->and($errors)->toContain('content.blocks[0].entries[4].refs[1] duplicates "night"')
        ->and($errors)->toContain('content.blocks[0].entries[4].refs[2] must be a note id');
});

test('rejects modifier entry ids duplicated across blocks in the whole table', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'second-modifiers',
        'kind' => 'modifier_list',
        'title' => 'More Modifiers',
        'columns' => [
            ['field' => 'label', 'label' => 'Modifier'],
            ['field' => 'value', 'label' => 'Value'],
        ],
        'entries' => [
            ['id' => 'literal-add', 'label' => 'Duplicate', 'value' => '+1'],
        ],
    ];

    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[2].entries[0].id duplicates "literal-add"');
});

test('rejects empty modifier list entries and missing label or value fields', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => 'DRM'],
    ];
    $content['blocks'][0]['entries'] = [];
    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[0].columns must contain exactly two columns')
        ->and($errors)->toContain('content.blocks[0].columns must define both label and value fields')
        ->and($errors)->toContain('content.blocks[0].entries must contain at least one entry');

    $content = validBasicTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => 'DRM'],
        ['field' => 'value', 'label' => 'Duplicate'],
    ];
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[0].columns must define both label and value fields');

    $content = validBasicTableContent();
    $content['blocks'][0]['columns'][0] = ['field' => 'value'];
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[0].columns[0].label is required');

    $content = validBasicTableContent();
    $content['blocks'][0]['columns'] = 'bad';
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[0].columns must be a list');

    $content = validBasicTableContent();
    $content['blocks'][0]['entries'] = 'bad';
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[0].entries must be a list');
});

test('rejects invalid modifier contributions and legacy fields', function (array $entry, string $expected): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['entries'] = [[
        'id' => 'entry',
        'label' => 'Entry',
        'value' => '+1',
        ...$entry,
    ]];

    expect(tableImportFailureMessageForContent($content))->toContain($expected);
})->with([
    'bucket without contribution' => [['bucket' => 'drm'], 'content.blocks[0].entries[0].bucket is not allowed without amount, manual, or factor'],
    'amount without bucket' => [['amount' => 1], 'content.blocks[0].entries[0].bucket is required when a contribution field is present'],
    'manual without bucket' => [['manual' => true], 'content.blocks[0].entries[0].bucket is required when a contribution field is present'],
    'factor without bucket' => [['factor' => ['numerator' => 1, 'denominator' => 2]], 'content.blocks[0].entries[0].bucket is required when a contribution field is present'],
    'conflicting amount and manual' => [['bucket' => 'drm', 'amount' => 1, 'manual' => true], 'content.blocks[0].entries[0] contribution fields are mutually exclusive'],
    'conflicting manual and factor' => [['bucket' => 'drm', 'manual' => true, 'factor' => ['numerator' => 1, 'denominator' => 2]], 'content.blocks[0].entries[0] contribution fields are mutually exclusive'],
    'non-string bucket' => [['bucket' => 1, 'amount' => 1], 'content.blocks[0].entries[0].bucket must be a bucket id'],
    'unknown bucket' => [['bucket' => 'missing', 'amount' => 1], 'content.blocks[0].entries[0].bucket references unknown bucket "missing"'],
    'amount on multiplicative bucket' => [['bucket' => 'fp', 'amount' => 2], 'content.blocks[0].entries[0].amount requires an additive bucket'],
    'manual on multiplicative bucket' => [['bucket' => 'fp', 'manual' => true], 'content.blocks[0].entries[0].manual requires an additive bucket'],
    'factor on additive bucket' => [['bucket' => 'drm', 'factor' => ['numerator' => 2, 'denominator' => 1]], 'content.blocks[0].entries[0].factor requires a multiplicative bucket'],
    'non-integer amount' => [['bucket' => 'drm', 'amount' => 1.5], 'content.blocks[0].entries[0].amount must be an integer'],
    'string amount' => [['bucket' => 'drm', 'amount' => '1'], 'content.blocks[0].entries[0].amount must be an integer'],
    'boolean amount' => [['bucket' => 'drm', 'amount' => true], 'content.blocks[0].entries[0].amount must be an integer'],
    'false manual' => [['bucket' => 'drm', 'manual' => false], 'content.blocks[0].entries[0].manual must be true'],
    'integer manual' => [['bucket' => 'drm', 'manual' => 1], 'content.blocks[0].entries[0].manual must be true'],
    'string manual' => [['bucket' => 'drm', 'manual' => 'true'], 'content.blocks[0].entries[0].manual must be true'],
    'factor scalar' => [['bucket' => 'fp', 'factor' => '1/2'], 'content.blocks[0].entries[0].factor must be an object with numerator and denominator'],
    'factor list' => [['bucket' => 'fp', 'factor' => [1, 2]], 'content.blocks[0].entries[0].factor must be an object with numerator and denominator'],
    'factor missing denominator' => [['bucket' => 'fp', 'factor' => ['numerator' => 1]], 'content.blocks[0].entries[0].factor.denominator is required'],
    'factor unknown key' => [['bucket' => 'fp', 'factor' => ['numerator' => 1, 'denominator' => 2, 'extra' => true]], 'content.blocks[0].entries[0].factor.extra is not a recognized key'],
    'factor zero numerator' => [['bucket' => 'fp', 'factor' => ['numerator' => 0, 'denominator' => 2]], 'content.blocks[0].entries[0].factor.numerator must be a positive integer'],
    'factor negative numerator' => [['bucket' => 'fp', 'factor' => ['numerator' => -1, 'denominator' => 2]], 'content.blocks[0].entries[0].factor.numerator must be a positive integer'],
    'factor string numerator' => [['bucket' => 'fp', 'factor' => ['numerator' => '1', 'denominator' => 2]], 'content.blocks[0].entries[0].factor.numerator must be a positive integer'],
    'factor zero denominator' => [['bucket' => 'fp', 'factor' => ['numerator' => 1, 'denominator' => 0]], 'content.blocks[0].entries[0].factor.denominator must be a positive integer'],
    'factor negative denominator' => [['bucket' => 'fp', 'factor' => ['numerator' => 1, 'denominator' => -2]], 'content.blocks[0].entries[0].factor.denominator must be a positive integer'],
    'factor float denominator' => [['bucket' => 'fp', 'factor' => ['numerator' => 1, 'denominator' => 2.5]], 'content.blocks[0].entries[0].factor.denominator must be a positive integer'],
    'legacy picker' => [['picker' => ['type' => 'fixed', 'value' => 1]], 'content.blocks[0].entries[0].picker is not a recognized key'],
    'legacy values' => [['values' => [1, 2]], 'content.blocks[0].entries[0].values is not a recognized key'],
    'legacy per-unit' => [['per_unit' => -1], 'content.blocks[0].entries[0].per_unit is not a recognized key'],
    'legacy options' => [['options' => []], 'content.blocks[0].entries[0].options is not a recognized key'],
    'legacy choice' => [['choice' => []], 'content.blocks[0].entries[0].choice is not a recognized key'],
    'legacy quantity' => [['quantity' => 1], 'content.blocks[0].entries[0].quantity is not a recognized key'],
]);

test('rejects malformed grids including headers, spans, cells, and refs', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'bad-grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['Bad', 'a', 'a'],
        'header' => [
            'bad',
            ['id' => 'header-1', 'label' => true, 'cells' => 'bad'],
            ['id' => 'header-1', 'label' => 'L2', 'cells' => [
                'bad',
                ['col' => 'missing', 'value' => 'x'],
                ['col' => 'a', 'value' => '', 'span' => 0, 'style' => 'plaid', 'refs' => ['missing']],
                ['col' => 'a', 'value' => 'x'],
                ['col' => 'a', 'value' => 'x', 'span' => 3],
                ['col' => 'a', 'value' => 'x', 'span' => 1, 'extra' => true],
            ]],
        ],
        'rows' => 'bad',
    ];

    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[2].columns[0] must be a kebab-case id')
        ->and($errors)->toContain('content.blocks[2].columns[2] duplicates "a"')
        ->and($errors)->toContain('content.blocks[2].header[0] must be an object')
        ->and($errors)->toContain('content.blocks[2].header[1].label must be a string or number')
        ->and($errors)->toContain('content.blocks[2].header[1].cells must be a list')
        ->and($errors)->toContain('content.blocks[2].header[2].id duplicates "header-1"')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[0] must be an object')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[1].col references unknown column "missing"')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[2].span must be a positive integer')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[2].style must be one of')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[2].refs[0] references unknown note "missing"')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[3].col repeats column "a"')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[4].col repeats column "a"')
        ->and($errors)->toContain('content.blocks[2].header[2].cells[5].extra is not a recognized key')
        ->and($errors)->toContain('content.blocks[2].rows must be a list');
});

test('rejects grid header span overflow and overlap and malformed rows and cells', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'span-grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a', 'b', 'c'],
        'header' => [
            ['label' => 'L', 'cells' => [
                ['col' => 'a', 'value' => 'x', 'span' => 2],
                ['col' => 'b', 'value' => 'x', 'span' => 2],
                ['col' => 'c', 'value' => 'x', 'span' => 2],
                ['col' => 'a', 'value' => 'y'],
            ]],
            ['label' => 'M', 'cells' => [
                ['col' => 'a', 'value' => 'x', 'span' => 2],
                ['col' => 'b', 'value' => 'x', 'span' => 1],
            ]],
        ],
        'rows' => [
            'bad',
            ['id' => 'Bad', 'label' => '', 'cells' => 'bad'],
            ['id' => 'r1', 'label' => 'R1', 'cells' => ['only-one']],
            ['id' => 'r1', 'label' => 'R2', 'cells' => [
                'ok',
                ['value' => '', 'style' => 'plaid', 'refs' => ['missing']],
                ['value' => 1, 'refs' => 'bad'],
            ]],
            ['id' => 'r2', 'label' => 'R3', 'cells' => [true, 1, 2]],
            ['id' => 'r3', 'label' => 'R4', 'cells' => [[], 1, 2]],
            ['id' => 'r4', 'label' => 'R5', 'cells' => [1, 2, 3], 'picker' => ['type' => 'fixed']],
        ],
    ];

    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[2].header[0].cells[1].span overlaps another header cell')
        ->and($errors)->toContain('content.blocks[2].header[0].cells[2].span exceeds the column count')
        ->and($errors)->toContain('content.blocks[2].header[0].cells[3].col repeats column "a"')
        ->and($errors)->toContain('content.blocks[2].header[0].cells[3].col must be ordered by column')
        ->and($errors)->toContain('content.blocks[2].header[1].cells[1].span overlaps another header cell')
        ->and($errors)->toContain('content.blocks[2].rows[0] must be an object')
        ->and($errors)->toContain('content.blocks[2].rows[1].id must be a kebab-case id')
        ->and($errors)->toContain('content.blocks[2].rows[1].label must be a non-empty string or number')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells must be a list')
        ->and($errors)->toContain('content.blocks[2].rows[2].cells must match the 3 columns')
        ->and($errors)->toContain('content.blocks[2].rows[3].id duplicates "r1"')
        ->and($errors)->toContain('content.blocks[2].rows[3].cells[1].style must be one of')
        ->and($errors)->toContain('content.blocks[2].rows[3].cells[1].refs[0] references unknown note "missing"')
        ->and($errors)->toContain('content.blocks[2].rows[3].cells[2].refs must be a list of note ids')
        ->and($errors)->toContain('content.blocks[2].rows[4].cells[0] must be a string or number')
        ->and($errors)->toContain('content.blocks[2].rows[5].cells[0].value is required')
        ->and($errors)->toContain('content.blocks[2].rows[6].picker is not a recognized key');
});

test('rejects malformed grid header and row containers', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'bad-containers',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a'],
        'header' => 'bad',
        'rows' => 'bad',
    ];
    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[2].header must be a list')
        ->and($errors)->toContain('content.blocks[2].rows must be a list');

    $content['blocks'][2]['columns'] = [];
    $content['blocks'][2]['header'] = [];
    $content['blocks'][2]['rows'] = [];
    expect(tableImportFailureMessageForContent($content))
        ->toContain('content.blocks[2].columns must be a non-empty list of column ids');

    $content = validBasicTableContent();
    unset($content['blocks'][0]['kind']);
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[0].kind is required');

    $content = validBasicTableContent();
    $content['blocks'][] = ['id' => 'grid', 'kind' => 'grid', 'title' => 'Grid', 'columns' => ['a'], 'rows' => []];
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[2].header is required');

    $content['blocks'][2] = [
        'id' => 'grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a'],
        'header' => [
            ['id' => 'head'],
            ['id' => 'head-2', 'label' => 'L', 'cells' => [['col' => 'a']]],
        ],
        'rows' => [
            ['id' => 'row', 'label' => 'R'],
        ],
    ];
    $errors = tableImportFailureMessageForContent($content);
    expect($errors)->toContain('content.blocks[2].header[0].cells is required')
        ->and($errors)->toContain('content.blocks[2].header[1].cells[0].value is required')
        ->and($errors)->toContain('content.blocks[2].rows[0].cells is required');

    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'missing-title-grid',
        'kind' => 'grid',
        'columns' => ['a'],
        'header' => [],
        'rows' => [],
    ];
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[2].title is required');

    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'missing-title-modifiers',
        'kind' => 'modifier_list',
        'columns' => [],
        'entries' => [],
    ];
    expect(tableImportFailureMessageForContent($content))->toContain('content.blocks[2].title is required');
});

test('rejects malformed rule token shapes', function (string $text): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['entries'][0]['label'] = $text;

    expect(tableImportFailureMessageForContent($content))->toContain('contains a malformed rule token');
})->with([
    'empty rule ref' => ['See {{L:}}'],
    'unclosed' => ['See {{L:1.2'],
    'unmatched close' => ['See 1.2}}'],
    'empty acronym' => ['See {{A: }}'],
    'empty custom label' => ['See {{L:1.2#}}'],
    'blank label' => ['See {{L:1.2#   }}'],
    'bad module slug' => ['See {{L:Bad:1.2}}'],
    'bad range' => ['See {{L:1.2-}}'],
]);

test('accepts valid labeled qualified range and acronym tokens', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][0]['entries'][0]['label'] = 'See {{L:core:1.2-1.4#Rules}} and {{A:FP}}';

    $game = GameImportFixture::coreGame(
        'Valid Tokens Game',
        'valid-tokens-game',
        ['tables/tokens.json' => GameImportFixtures::table('tokens', 'Tokens', $content)],
        ['tables' => 'tables'],
    );

    $game->import()->assertSuccessful();
});

test('rejects malformed grid row refs, styles, and multi-part cells', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'parts-grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a', 'b', 'c'],
        'header' => [['label' => '', 'cells' => []]],
        'rows' => [
            ['id' => 'id-row', 'label' => 'Refs', 'cells' => ['x', 'y', 'z'], 'refs' => ['missing'], 'style' => 'plaid'],
            ['id' => 'parts-row', 'label' => 'Parts', 'cells' => [
                ['parts' => 'bad'],
                ['parts' => []],
                ['parts' => [
                    'bad',
                    ['key' => 'Bad', 'value' => 1, 'style' => 'plaid', 'refs' => ['missing']],
                    ['key' => 'ok', 'value' => true],
                    ['key' => 'ok', 'value' => 2],
                    ['key' => 'extra', 'value' => 3, 'extra' => true],
                ]],
            ]],
            ['id' => 'mixed-cell', 'label' => 'Mixed', 'cells' => [
                ['value' => 1, 'parts' => []],
                2,
                3,
            ]],
        ],
    ];

    $errors = tableImportFailureMessageForContent($content);

    expect($errors)->toContain('content.blocks[2].rows[0].refs[0] references unknown note "missing"')
        ->and($errors)->toContain('content.blocks[2].rows[0].style must be one of')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[0].parts must be a list')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[1].parts must contain at least one part')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[0] must be an object')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[1].key must be a kebab-case id')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[1].style must be one of')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[1].refs[0] references unknown note "missing"')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[2].value must be a string or number')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[3].key duplicates "ok"')
        ->and($errors)->toContain('content.blocks[2].rows[1].cells[2].parts[4].extra is not a recognized key')
        ->and($errors)->toContain('content.blocks[2].rows[2].cells[0].value is not a recognized key');
});

test('rejects parts missing keys and invalid part values', function (): void {
    $content = validBasicTableContent();
    $content['blocks'][] = [
        'id' => 'part-keys-grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a'],
        'header' => [['label' => '', 'cells' => []]],
        'rows' => [
            ['id' => 'row', 'label' => 'Row', 'cells' => [
                ['parts' => [['value' => 1]]],
            ]],
        ],
    ];

    expect(tableImportFailureMessageForContent($content))
        ->toContain('content.blocks[2].rows[0].cells[0].parts[0].key is required');
});
