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

test('accepts valid table-level choice and number context inputs', function (): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [
        [
            'id' => 'target-type',
            'label' => 'Target type',
            'type' => 'choice',
            'choices' => [
                ['value' => 'vehicle', 'label' => 'Vehicle'],
                ['value' => 'infantry', 'label' => 'Infantry'],
            ],
        ],
        [
            'id' => 'range-band',
            'label' => 'Range band',
            'type' => 'choice',
            'choices' => [
                ['value' => 'band-0-6', 'label' => '0–6', 'min' => 0, 'max' => 6],
                ['value' => 'band-7-54', 'label' => '7–54', 'min' => 7, 'max' => 54],
                ['value' => 'band-over-54', 'label' => '> 54', 'min' => 55],
            ],
        ],
        [
            'id' => 'range',
            'label' => 'Range in hexes',
            'type' => 'number',
            'min' => 0,
            'max' => 200,
        ],
    ];

    $validator = new TableContentValidator();

    expect($validator->errors($content))->toBe([]);
    $validator->assertValid($content);
});

test('rejects invalid bounded choice ranges with clear errors', function (array $choices, string $expected): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [[
        'id' => 'range-band',
        'label' => 'Range band',
        'type' => 'choice',
        'choices' => $choices,
    ]];

    expectTableErrors((new TableContentValidator())->errors($content), $expected);
})->with([
    'overlapping ranges' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
            ['value' => 'band-b', 'label' => 'B', 'min' => 6, 'max' => 12],
        ],
        'contexts[0].choices[1].min must be 7 to be ordered and not overlap the previous range',
    ],
    'gap between ranges' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
            ['value' => 'band-b', 'label' => 'B', 'min' => 8, 'max' => 12],
        ],
        'contexts[0].choices[1].min must be 7 to avoid a gap after the previous range',
    ],
    'out-of-order ranges' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 13, 'max' => 18],
            ['value' => 'band-b', 'label' => 'B', 'min' => 0, 'max' => 6],
        ],
        'contexts[0].choices[1].min must be 19 to be ordered and not overlap the previous range',
    ],
    'missing min on bounded choice' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'max' => 6],
            ['value' => 'band-b', 'label' => 'B', 'min' => 7, 'max' => 12],
        ],
        'contexts[0].choices[0].min is required when choices define bounds',
    ],
    'missing min on unbounded sibling' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
            ['value' => 'band-b', 'label' => 'B'],
        ],
        'contexts[0].choices[1].min is required when choices define bounds',
    ],
    'open-ended max on non-final choice' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 0],
            ['value' => 'band-b', 'label' => 'B', 'min' => 7, 'max' => 12],
        ],
        'contexts[0].choices[0].max is required on every choice except the last',
    ],
    'open-ended max only allowed on last choice' => [
        [
            ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
            ['value' => 'band-b', 'label' => 'B', 'min' => 7],
            ['value' => 'band-c', 'label' => 'C', 'min' => 13, 'max' => 18],
        ],
        'contexts[0].choices[1].max is required on every choice except the last',
    ],
]);

test('rejects malformed context inputs and choice shapes', function (): void {
    $content = validAmbushTableContent();
    $content['contexts'] = 'bad';
    expectTableErrors((new TableContentValidator())->errors($content), 'contexts must be a list');

    $content['contexts'] = [
        'bad',
        ['id' => 'Bad', 'label' => '', 'type' => 'chart'],
        ['id' => 'dup', 'label' => 'One', 'type' => 'number', 'extra' => true],
        ['id' => 'dup', 'label' => 'Two', 'type' => 'choice', 'choices' => []],
        ['id' => 'choice-bad', 'label' => 'Choice', 'type' => 'choice', 'choices' => 'bad'],
        ['id' => 'choice-items', 'label' => 'Choice', 'type' => 'choice', 'choices' => [
            'bad',
            ['id' => 'x', 'value' => 'Bad Value', 'label' => 'X'],
            ['value' => 'ok', 'label' => '', 'min' => '0', 'max' => 5],
            ['value' => 'ok', 'label' => 'Duplicate', 'min' => 9, 'max' => 3],
            ['value' => 'missing-label'],
        ]],
        ['id' => 'number-bad', 'label' => 'Number', 'type' => 'number', 'min' => '0', 'max' => 5],
        ['id' => 'number-bad-max', 'label' => 'Number', 'type' => 'number', 'min' => 0, 'max' => '5'],
        ['id' => 'number-bounds', 'label' => 'Number', 'type' => 'number', 'min' => 9, 'max' => 3],
        ['id' => 'number-choices', 'label' => 'Number', 'type' => 'number', 'choices' => []],
        ['id' => 'choice-missing', 'label' => 'Choice', 'type' => 'choice'],
    ];

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'contexts[0] must be an object');
    expectTableErrors($errors, 'contexts[1].type must be "choice" or "number"');
    expectTableErrors($errors, 'contexts[2].extra is not a recognized key');
    expectTableErrors($errors, 'contexts[3].id duplicates "dup"');
    expectTableErrors($errors, 'contexts[3].choices must contain at least one choice');
    expectTableErrors($errors, 'contexts[4].choices must be a list');
    expectTableErrors($errors, 'contexts[5].choices[0] must be an object');
    expectTableErrors($errors, 'contexts[5].choices[1].id is not a recognized key');
    expectTableErrors($errors, 'contexts[5].choices[2].label must be a non-empty string');
    expectTableErrors($errors, 'contexts[5].choices[2].min must be an integer');
    expectTableErrors($errors, 'contexts[5].choices[3].value duplicates "ok"');
    expectTableErrors($errors, 'contexts[5].choices[3].min must not be greater than max');
    expectTableErrors($errors, 'contexts[5].choices[4].label is required');
    expectTableErrors($errors, 'contexts[6].min must be an integer');
    expectTableErrors($errors, 'contexts[7].max must be an integer');
    expectTableErrors($errors, 'contexts[8].min must not be greater than max');
    expectTableErrors($errors, 'contexts[9].choices is not a recognized key');
    expectTableErrors($errors, 'contexts[10].choices is required');
});

test('rejects malformed context labels, ids, and choice values', function (): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [
        'bad',
        ['id' => 'Bad', 'label' => '', 'type' => 'number'],
        ['id' => 'choices', 'label' => 'Choices', 'type' => 'choice', 'choices' => [
            ['value' => 'Bad', 'label' => 'Bad'],
        ]],
    ];

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'contexts[0] must be an object');
    expectTableErrors($errors, 'contexts[1].id must be a kebab-case id');
    expectTableErrors($errors, 'contexts[1].label must be a non-empty string');
    expectTableErrors($errors, 'contexts[2].choices[0].value must be a kebab-case id');
});

test('accepts valid picker metadata, multi-part grid cells, and row refs', function (): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [
        ['id' => 'target-type', 'label' => 'Target type', 'type' => 'choice', 'choices' => [
            ['value' => 'vehicle', 'label' => 'Vehicle'],
            ['value' => 'infantry', 'label' => 'Infantry'],
        ]],
        ['id' => 'range-band', 'label' => 'Range band', 'type' => 'choice', 'choices' => [
            ['value' => 'band-a', 'label' => 'Band A', 'min' => 0, 'max' => 6],
            ['value' => 'band-b', 'label' => 'Band B', 'min' => 7],
        ]],
        ['id' => 'count', 'label' => 'Count', 'type' => 'number'],
    ];
    $content['blocks'][0]['entries'] = [
        ['id' => 'fixed', 'label' => 'Fixed', 'value' => '+2', 'picker' => ['type' => 'fixed', 'value' => 2]],
        ['id' => 'choice', 'label' => 'Choice', 'value' => '+2/+3', 'picker' => [
            'type' => 'choice',
            'options' => [
                ['id' => 'standard', 'label' => '+2', 'value' => 2],
                ['id' => 'heavy', 'label' => '+3', 'value' => 3],
            ],
        ]],
        ['id' => 'quantity', 'label' => 'Quantity', 'value' => '-1 each', 'picker' => ['type' => 'quantity', 'per_unit' => -1]],
        ['id' => 'lookup', 'label' => 'Lookup', 'value' => '+1/+2', 'picker' => [
            'type' => 'context_lookup',
            'context' => 'range-band',
            'values' => ['band-a' => 1, 'band-b' => 2],
        ]],
    ];
    $content['blocks'][] = [
        'id' => 'grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['band-a', 'band-b'],
        'header' => [
            ['label' => 'Range', 'cells' => [
                ['col' => 'band-a', 'value' => 'A'],
                ['col' => 'band-b', 'value' => 'B'],
            ]],
        ],
        'rows' => [
            [
                'id' => 'lookup-row',
                'label' => 'Row',
                'refs' => ['night'],
                'style' => 'orange',
                'picker' => ['type' => 'context_lookup', 'context' => 'range-band'],
                'cells' => [['value' => 1], 2],
            ],
            [
                'id' => 'parts-row',
                'label' => 'Parts',
                'cells' => [
                    ['parts' => [
                        ['key' => 'black', 'value' => 1],
                        ['key' => 'red', 'value' => 2, 'style' => 'red', 'refs' => ['night']],
                    ]],
                    2,
                ],
            ],
        ],
    ];

    $validator = new TableContentValidator();

    expect($validator->errors($content))->toBe([]);
    $validator->assertValid($content);
});

test('rejects malformed picker metadata on modifier entries', function (mixed $picker, string $expected): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [
        ['id' => 'target-type', 'label' => 'Target type', 'type' => 'choice', 'choices' => [
            ['value' => 'vehicle', 'label' => 'Vehicle'],
            ['value' => 'infantry', 'label' => 'Infantry'],
        ]],
        ['id' => 'count', 'label' => 'Count', 'type' => 'number'],
    ];
    $content['blocks'][0]['entries'][0]['picker'] = $picker;

    expectTableErrors(
        (new TableContentValidator())->errors($content),
        $expected,
    );
})->with([
    'not an object' => ['bad', 'blocks[0].entries[0].picker must be an object'],
    'missing type' => [['value' => 1], 'blocks[0].entries[0].picker.type is required'],
    'unknown type' => [['type' => 'formula'], 'blocks[0].entries[0].picker.type must be one of: fixed, choice, quantity, context_lookup'],
    'fixed missing value' => [['type' => 'fixed'], 'blocks[0].entries[0].picker.value is required'],
    'fixed unknown key' => [['type' => 'fixed', 'value' => 1, 'extra' => true], 'blocks[0].entries[0].picker.extra is not a recognized key'],
    'fixed non-integer' => [['type' => 'fixed', 'value' => true], 'blocks[0].entries[0].picker.value must be an integer'],
    'choice missing options' => [['type' => 'choice'], 'blocks[0].entries[0].picker.options is required'],
    'choice options not list' => [['type' => 'choice', 'options' => 'bad'], 'blocks[0].entries[0].picker.options must be a list'],
    'choice options empty' => [['type' => 'choice', 'options' => []], 'blocks[0].entries[0].picker.options must contain at least one option'],
    'choice option not object' => [['type' => 'choice', 'options' => ['bad']], 'blocks[0].entries[0].picker.options[0] must be an object'],
    'choice option missing fields' => [['type' => 'choice', 'options' => [['id' => 'one']]], 'blocks[0].entries[0].picker.options[0].label is required'],
    'choice option invalid id' => [['type' => 'choice', 'options' => [['id' => 'Bad', 'label' => 'One', 'value' => 1]]], 'blocks[0].entries[0].picker.options[0].id must be a kebab-case id'],
    'choice option duplicate id' => [['type' => 'choice', 'options' => [
        ['id' => 'one', 'label' => 'One', 'value' => 1],
        ['id' => 'one', 'label' => 'Again', 'value' => 2],
    ]], 'blocks[0].entries[0].picker.options[1].id duplicates "one"'],
    'choice option empty label' => [['type' => 'choice', 'options' => [['id' => 'one', 'label' => '', 'value' => 1]]], 'blocks[0].entries[0].picker.options[0].label must be a non-empty string'],
    'choice option non-integer' => [['type' => 'choice', 'options' => [['id' => 'one', 'label' => 'One', 'value' => '1']]], 'blocks[0].entries[0].picker.options[0].value must be an integer'],
    'quantity missing per-unit' => [['type' => 'quantity'], 'blocks[0].entries[0].picker.per_unit is required'],
    'quantity non-integer' => [['type' => 'quantity', 'per_unit' => 1.5], 'blocks[0].entries[0].picker.per_unit must be an integer'],
    'lookup missing context' => [['type' => 'context_lookup', 'values' => ['vehicle' => 1]], 'blocks[0].entries[0].picker.context is required'],
    'lookup missing values' => [['type' => 'context_lookup', 'context' => 'target-type'], 'blocks[0].entries[0].picker.values is required'],
    'lookup unknown context' => [['type' => 'context_lookup', 'context' => 'missing', 'values' => ['vehicle' => 1]], 'blocks[0].entries[0].picker.context references unknown context "missing"'],
    'lookup number context' => [['type' => 'context_lookup', 'context' => 'count', 'values' => ['vehicle' => 1]], 'blocks[0].entries[0].picker.context must reference a choice context'],
    'lookup values not mapping' => [['type' => 'context_lookup', 'context' => 'target-type', 'values' => ['vehicle', 'infantry']], 'blocks[0].entries[0].picker.values must map each choice value to an integer'],
    'lookup values empty list' => [['type' => 'context_lookup', 'context' => 'target-type', 'values' => []], 'blocks[0].entries[0].picker.values must map each choice value to an integer'],
    'lookup unknown choice' => [['type' => 'context_lookup', 'context' => 'target-type', 'values' => ['vehicle' => 1, 'infantry' => 2, 'aircraft' => 3]], 'blocks[0].entries[0].picker.values.aircraft does not match a choice value'],
    'lookup non-integer value' => [['type' => 'context_lookup', 'context' => 'target-type', 'values' => ['vehicle' => '1', 'infantry' => 2]], 'blocks[0].entries[0].picker.values.vehicle must be an integer'],
    'lookup missing choice' => [['type' => 'context_lookup', 'context' => 'target-type', 'values' => ['vehicle' => 1]], 'blocks[0].entries[0].picker.values is missing choice value "infantry"'],
]);

test('rejects malformed picker metadata on grid rows', function (mixed $extra, string $expected): void {
    $content = validAmbushTableContent();
    $content['contexts'] = [
        ['id' => 'range-band', 'label' => 'Range band', 'type' => 'choice', 'choices' => [
            ['value' => 'band-a', 'label' => 'A'],
            ['value' => 'band-b', 'label' => 'B'],
        ]],
        ['id' => 'count', 'label' => 'Count', 'type' => 'number'],
    ];
    $content['blocks'][] = [
        'id' => 'grid',
        'kind' => 'grid',
        'title' => 'Grid',
        'columns' => ['band-a', 'band-b'],
        'header' => [['label' => 'R', 'cells' => [['col' => 'band-a', 'value' => 'A']]]],
        'rows' => [array_merge([
            'id' => 'row',
            'label' => 'Row',
            'cells' => [1, 2],
            'picker' => ['type' => 'context_lookup', 'context' => 'range-band'],
        ], $extra)],
    ];

    expectTableErrors((new TableContentValidator())->errors($content), $expected);
})->with([
    'unknown context' => [['picker' => ['type' => 'context_lookup', 'context' => 'missing']], 'blocks[1].rows[0].picker.context references unknown context "missing"'],
    'number context' => [['picker' => ['type' => 'context_lookup', 'context' => 'count']], 'blocks[1].rows[0].picker.context must reference a choice context'],
    'values key' => [['picker' => ['type' => 'context_lookup', 'context' => 'range-band', 'values' => ['band-a' => 1]]], 'blocks[1].rows[0].picker.values is not a recognized key'],
    'missing column' => [['picker' => ['type' => 'context_lookup', 'context' => 'range-band'], 'cells' => [1, 'bad']], 'blocks[1].rows[0].picker context choice "band-b" has no integer grid cell'],
    'parts cell' => [['picker' => ['type' => 'context_lookup', 'context' => 'range-band'], 'cells' => [1, ['parts' => [['key' => 'red', 'value' => 2]]]]], 'blocks[1].rows[0].picker context choice "band-b" has no integer grid cell'],
]);

test('rejects malformed grid row refs, styles, and multi-part cells', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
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

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[1].rows[0].refs[0] references unknown note "missing"');
    expectTableErrors($errors, 'blocks[1].rows[0].style must be one of');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[0].parts must be a list');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[1].parts must contain at least one part');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[0] must be an object');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[1].key must be a kebab-case id');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[1].style must be one of');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[1].refs[0] references unknown note "missing"');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[2].value must be a string or number');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[3].key duplicates "ok"');
    expectTableErrors($errors, 'blocks[1].rows[1].cells[2].parts[4].extra is not a recognized key');
    expectTableErrors($errors, 'blocks[1].rows[2].cells[0].value is not a recognized key');
});

test('rejects parts as a non-list and invalid part values', function (): void {
    $content = validAmbushTableContent();
    $content['blocks'][] = [
        'id' => 'grid',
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

    $errors = (new TableContentValidator())->errors($content);

    expectTableErrors($errors, 'blocks[1].rows[0].cells[0].parts[0].key is required');
});

test('assertValid throws a clear DomainException', function (): void {
    $content = validAmbushTableContent();
    $content['title'] = '';

    expect(fn () => (new TableContentValidator())->assertValid($content))
        ->toThrow(DomainException::class, 'Invalid table content:');
});
