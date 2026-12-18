<?php

declare(strict_types=1);

use App\Services\TableContentValidator;

/**
 * @return array<string, mixed>
 */
function validAmbushTableContent(): array
{
    return [
        'title' => 'A11.4 Ambush',
        'notes' => [
            ['id' => 'night', 'marker' => '†', 'text' => 'Night check.', 'style' => 'orange'],
        ],
        'blocks' => [
            [
                'id' => 'drm',
                'kind' => 'modifier_list',
                'title' => '< enemy dr by at least 3',
                'columns' => [
                    ['field' => 'value', 'label' => 'drm'],
                    ['field' => 'label', 'label' => 'Cause'],
                ],
                'entries' => [
                    [
                        'id' => 'cavalry',
                        'label' => 'Cavalry, vehicle, pillbox',
                        'value' => '+2',
                        'refs' => ['night'],
                        'style' => 'orange',
                    ],
                    ['id' => 'concealed', 'label' => 'Concealed', 'value' => '-2'],
                ],
            ],
        ],
    ];
}

/**
 * @param  list<string>  $errors
 */
function expectTableErrors(array $errors, string $expected): void
{
    expect(implode("\n", $errors))->toContain($expected);
}

test('accepts valid generic table content with both block kinds', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'ift',
        'kind' => 'grid',
        'title' => 'Infantry Fire Table',
        'columns' => ['fp1', 'fp2', 'fp4'],
        'header' => [
            [
                'id' => 'header-1',
                'label' => 'DR/FP',
                'cells' => [
                    ['col' => 'fp1', 'value' => '1/20'],
                    ['col' => 'fp2', 'value' => '4/37', 'span' => 2, 'style' => 'red', 'refs' => ['night']],
                ],
            ],
        ],
        'rows' => [
            [
                'id' => 'dr-0',
                'label' => '≤0',
                'cells' => ['1KIA', 2, ['value' => '3KIA', 'style' => 'orange', 'refs' => ['night']]],
            ],
        ],
    ];

    $validator = new TableContentValidator();

    expect($validator->errors($content))->toBe([]);
    $validator->assertValid($content);
});

test('rejects non-object content and missing document keys', function (): void {
    $validator = new TableContentValidator();

    expectTableErrors($validator->errors('not a table'), 'must be an object');
    expectTableErrors($validator->errors([]), 'title is required');
    expectTableErrors($validator->errors([]), 'notes is required');
    expectTableErrors($validator->errors([]), 'blocks is required');
});

test('rejects malformed document fields and unknown keys', function (): void {
    $errors = (new TableContentValidator())->errors([
        'title' => '',
        'notes' => 'bad',
        'blocks' => [],
        'extra' => true,
    ]);

    expectTableErrors($errors, 'extra is not a recognized key');
    expectTableErrors($errors, 'title must be a non-empty string');
    expectTableErrors($errors, 'notes must be a list');
    expectTableErrors($errors, 'blocks must contain at least one block');
});

test('rejects malformed notes and note token errors', function (string $notes, string $expected): void {
    $content = validAmbushTableContent();
    /** @var array<mixed> $decoded */
    $decoded = json_decode($notes, true);
    $content['notes'] = $decoded;

    expectTableErrors((new TableContentValidator())->errors($content), $expected);
})->with([
    'not a list' => ['{"id":"a"}', 'notes must be a list'],
    'not an object' => [json_encode(['bad']), 'notes[0] must be an object'],
    'missing id' => [json_encode([['text' => 'Note']]), 'notes[0].id is required'],
    'unknown key' => [json_encode([['id' => 'a', 'text' => 'Note', 'bad' => true]]), 'notes[0].bad is not a recognized key'],
    'invalid id' => [json_encode([['id' => 'Bad_ID', 'text' => 'Note']]), 'notes[0].id must be a kebab-case id'],
    'duplicate id' => [json_encode([['id' => 'a', 'text' => 'One'], ['id' => 'a', 'text' => 'Two']]), 'notes[1].id duplicates "a"'],
    'missing marker and text' => [json_encode([['id' => 'a']]), 'notes[0] must define marker or text'],
    'bad marker' => [json_encode([['id' => 'a', 'marker' => '']]), 'notes[0].marker must be a non-empty string'],
    'bad text' => [json_encode([['id' => 'a', 'text' => 5]]), 'notes[0].text must be a non-empty string'],
    'bad style' => [json_encode([['id' => 'a', 'text' => 'Note', 'style' => 'plaid']]), 'notes[0].style must be one of'],
    'broken rule token' => [json_encode([['id' => 'a', 'text' => 'See {{L:}}']]), 'notes[0].text contains a malformed rule token'],
]);

test('rejects malformed blocks and unknown block kinds', function (): void {
    $base = validAmbushTableContent();

    expectTableErrors(
        (new TableContentValidator())->errors([...$base, 'blocks' => 'bad']),
        'blocks must be a list',
    );

    $errors = (new TableContentValidator())->errors([
        ...$base,
        'blocks' => [
            'bad',
            ['id' => 'Bad', 'kind' => 'modifier_list'],
            ['id' => 'block', 'kind' => 'chart'],
            ['id' => 'block', 'kind' => 'grid', 'title' => 'T', 'columns' => 'bad', 'header' => [], 'rows' => []],
        ],
    ]);

    expectTableErrors($errors, 'blocks[0] must be an object');
    expectTableErrors($errors, 'blocks[1].id must be a kebab-case id');
    expectTableErrors($errors, 'blocks[1].title is required');
    expectTableErrors($errors, 'blocks[2].kind must be "modifier_list" or "grid"');
    expectTableErrors($errors, 'blocks[3].columns must be a non-empty list of column ids');
});

test('rejects malformed modifier list entries and columns with missing keys', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'][0] = 'bad';
    $content['blocks'][0]['entries'][0] = ['id' => 'one', 'label' => 'One'];
    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[0].columns[0] must be an object');
    expectTableErrors($errors, 'blocks[0].entries[0].value is required');
});

test('rejects malformed modifier lists', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => ''],
        ['field' => 'other', 'label' => 'Cause'],
        ['field' => 'value', 'label' => 'Duplicate'],
    ];
    $content['blocks'][0]['entries'] = [
        'bad',
        ['id' => 'Bad', 'label' => '', 'value' => '', 'refs' => ['missing'], 'style' => 'plaid'],
        ['id' => 'ok', 'label' => 'See {{X:nope}}', 'value' => true],
        ['id' => 'ok', 'label' => 'Dup', 'value' => 1.5, 'refs' => 'bad'],
        ['id' => 'third', 'label' => 'Bad token', 'value' => '{{L:core:1.2-}}', 'refs' => ['night', 'night', 'Bad']],
    ];

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[0].columns must contain exactly two columns');
    expectTableErrors($errors, 'blocks[0].columns[0].label must be a non-empty string');
    expectTableErrors($errors, 'blocks[0].columns[1].field must be "label" or "value"');
    expectTableErrors($errors, 'blocks[0].columns[2].field duplicates "value"');
    expectTableErrors($errors, 'blocks[0].entries[0] must be an object');
    expectTableErrors($errors, 'blocks[0].entries[1].id must be a kebab-case id');
    expectTableErrors($errors, 'blocks[0].entries[1].label must be a non-empty string');
    expectTableErrors($errors, 'blocks[0].entries[1].value must be a non-empty string or number');
    expectTableErrors($errors, 'blocks[0].entries[1].refs[0] references unknown note "missing"');
    expectTableErrors($errors, 'blocks[0].entries[1].style must be one of');
    expectTableErrors($errors, 'blocks[0].entries[2].label contains an unsupported token prefix');
    expectTableErrors($errors, 'blocks[0].entries[2].value must be a non-empty string or number');
    expectTableErrors($errors, 'blocks[0].entries[3].id duplicates "ok"');
    expectTableErrors($errors, 'blocks[0].entries[3].refs must be a list of note ids');
    expectTableErrors($errors, 'blocks[0].entries[4].value contains a malformed rule token');
    expectTableErrors($errors, 'blocks[0].entries[4].refs[1] duplicates "night"');
    expectTableErrors($errors, 'blocks[0].entries[4].refs[2] must be a note id');
});

test('rejects empty modifier list entries and missing label or value fields', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => 'DRM'],
    ];
    $content['blocks'][0]['entries'] = [];
    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[0].columns must contain exactly two columns');
    expectTableErrors($errors, 'blocks[0].columns must define both label and value fields');
    expectTableErrors($errors, 'blocks[0].entries must contain at least one entry');

    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'] = [
        ['field' => 'value', 'label' => 'DRM'],
        ['field' => 'value', 'label' => 'Duplicate'],
    ];
    expectTableErrors((new TableContentValidator())->errors($content), 'blocks[0].columns must define both label and value fields');

    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'][0] = ['field' => 'value'];
    expectTableErrors((new TableContentValidator())->errors($content), 'blocks[0].columns[0].label is required');

    $content = validAmbushTableContent();
    $content['blocks'][0]['columns'] = 'bad';
    expectTableErrors((new TableContentValidator())->errors($content), 'blocks[0].columns must be a list');

    $content = validAmbushTableContent();
    $content['blocks'][0]['entries'] = 'bad';
    expectTableErrors((new TableContentValidator())->errors($content), 'blocks[0].entries must be a list');
});

test('accepts a blank grid header row label for an unlabeled corner cell', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a', 'b'],
        'header' => [
            ['label' => '', 'cells' => [['col' => 'a', 'value' => 'Group', 'span' => 2]]],
            ['label' => 'Row', 'cells' => [['col' => 'a', 'value' => 'A'], ['col' => 'b', 'value' => 'B']]],
        ],
        'rows' => [
            ['id' => 'r1', 'label' => 'One', 'cells' => [1, 2]],
        ],
    ];

    expect((new TableContentValidator())->errors($content))->toBe([]);
});

test('rejects malformed grids including headers, spans, cells, and refs', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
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

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[1].columns[0] must be a kebab-case id');
    expectTableErrors($errors, 'blocks[1].columns[2] duplicates "a"');
    expectTableErrors($errors, 'blocks[1].header[0] must be an object');
    expectTableErrors($errors, 'blocks[1].header[1].label must be a string or number');
    expectTableErrors($errors, 'blocks[1].header[1].cells must be a list');
    expectTableErrors($errors, 'blocks[1].header[2].id duplicates "header-1"');
    expectTableErrors($errors, 'blocks[1].header[2].cells[0] must be an object');
    expectTableErrors($errors, 'blocks[1].header[2].cells[1].col references unknown column "missing"');
    expectTableErrors($errors, 'blocks[1].header[2].cells[2].span must be a positive integer');
    expectTableErrors($errors, 'blocks[1].header[2].cells[2].style must be one of');
    expectTableErrors($errors, 'blocks[1].header[2].cells[2].refs[0] references unknown note "missing"');
    expectTableErrors($errors, 'blocks[1].header[2].cells[3].col repeats column "a"');
    expectTableErrors($errors, 'blocks[1].header[2].cells[4].col repeats column "a"');
    expectTableErrors($errors, 'blocks[1].header[2].cells[5].extra is not a recognized key');
    expectTableErrors($errors, 'blocks[1].rows must be a list');
});

test('rejects grid header span overflow/overlap and malformed rows/cells', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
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
        ],
    ];

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[1].header[0].cells[1].span overlaps another header cell');
    expectTableErrors($errors, 'blocks[1].header[0].cells[2].span exceeds the column count');
    expectTableErrors($errors, 'blocks[1].header[0].cells[3].col repeats column "a"');
    expectTableErrors($errors, 'blocks[1].header[0].cells[3].col must be ordered by column');
    expectTableErrors($errors, 'blocks[1].header[1].cells[1].span overlaps another header cell');
    expectTableErrors($errors, 'blocks[1].rows[0] must be an object');
    expectTableErrors($errors, 'blocks[1].rows[1].id must be a kebab-case id');
    expectTableErrors($errors, 'blocks[1].rows[1].label must be a non-empty string or number');
    expectTableErrors($errors, 'blocks[1].rows[1].cells must be a list');
    expectTableErrors($errors, 'blocks[1].rows[2].cells must match the 3 columns');
    expectTableErrors($errors, 'blocks[1].rows[3].id duplicates "r1"');
    expectTableErrors($errors, 'blocks[1].rows[3].cells[1].style must be one of');
    expectTableErrors($errors, 'blocks[1].rows[3].cells[1].refs[0] references unknown note "missing"');
    expectTableErrors($errors, 'blocks[1].rows[3].cells[2].refs must be a list of note ids');
    expectTableErrors($errors, 'blocks[1].rows[4].cells[0] must be a string or number');
    expectTableErrors($errors, 'blocks[1].rows[5].cells[0].value is required');
});

test('rejects malformed grid header/rows containers', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['a'],
        'header' => 'bad',
        'rows' => 'bad',
    ];
    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[1].header must be a list');
    expectTableErrors($errors, 'blocks[1].rows must be a list');

    $content['blocks'][1]['columns'] = [];
    $content['blocks'][1]['header'] = [];
    $content['blocks'][1]['rows'] = [];
    expectTableErrors(
        (new TableContentValidator())->errors($content),
        'blocks[1].columns must be a non-empty list of column ids',
    );

    $content = validAmbushTableContent();
    unset($content['blocks'][0]['kind']);
    expectTableErrors((new TableContentValidator())->errors($content), 'blocks[0].kind is required');

    $content = validAmbushTableContent();
    $content['blocks'][] = ['id' => 'grid', 'kind' => 'grid', 'title' => 'Grid', 'columns' => ['a'], 'rows' => []];
    expectTableErrors(
        (new TableContentValidator())->errors($content),
        'blocks[1].header is required',
    );

    $content['blocks'][1] = [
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
    $errors = (new TableContentValidator())->errors($content);
    expectTableErrors($errors, 'blocks[1].header[0].cells is required');
    expectTableErrors($errors, 'blocks[1].header[1].cells[0].value is required');
    expectTableErrors($errors, 'blocks[1].rows[0].cells is required');
});

test('rejects malformed rule token shapes', function (string $text): void {
    $content = validAmbushTableContent();
    $content['blocks'][0]['entries'][0]['label'] = $text;

    expectTableErrors((new TableContentValidator())->errors($content), 'contains a malformed rule token');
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
    $content = validAmbushTableContent();
    $content['blocks'][0]['entries'][0]['label'] = 'See {{L:core:1.2-1.4#Rules}} and {{A:FP}}';

    expect((new TableContentValidator())->errors($content))->toBe([]);
});

test('assertValid throws a clear DomainException', function (): void {
    $content = validAmbushTableContent();
    $content['title'] = '';

    expect(fn () => (new TableContentValidator())->assertValid($content))
        ->toThrow(DomainException::class, 'Invalid table content:');
});
