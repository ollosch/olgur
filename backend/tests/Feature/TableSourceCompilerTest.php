<?php

declare(strict_types=1);

use App\Services\TableSourceCompiler;
use Symfony\Component\Yaml\Yaml;

use function Pest\Laravel\artisan;

/**
 * @param  array<string, mixed>  $data
 */
function writeTableSource(string $path, array $data): void
{
    file_put_contents($path, Yaml::dump($data, 8, 2));
}

/**
 * @return array<string, mixed>
 */
function portableTableSource(): array
{
    return [
        'slug' => 'portable',
        'name' => 'Portable Table',
        'title' => 'Portable Table',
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
                    ['id' => 'one', 'label' => 'One', 'value' => '+1', 'style' => 'red'],
                ],
            ],
        ],
    ];
}

/**
 * @param  array<string, mixed>  $content
 * @return array<string, mixed>
 */
function tableSourceWithContent(array $content): array
{
    return [
        'slug' => 'broken',
        'name' => 'Broken Table',
        'title' => $content['title'] ?? 'Broken Table',
        'notes' => $content['notes'] ?? [],
        'blocks' => $content['blocks'] ?? [],
    ];
}

test('committed Ambush YAML compiles to canonical table JSON', function (): void {
    $tables = (new TableSourceCompiler())->compilePath(base_path('resources/tables/asl/ambush.yaml'));

    expect($tables)->toHaveCount(1);

    $table = $tables[0];
    expect(array_keys($table))->toBe(['slug', 'name', 'content'])
        ->and($table['slug'])->toBe('ambush')
        ->and($table['name'])->toBe('A11.4 Ambush')
        ->and(array_keys($table['content']))->toBe(['title', 'notes', 'blocks'])
        ->and($table['content']['title'])->toBe('A11.4 Ambush')
        ->and($table['content']['notes'])->toBe([]);

    $block = $table['content']['blocks'][0];
    expect(array_keys($block))->toBe(['id', 'kind', 'title', 'columns', 'entries'])
        ->and($block['id'])->toBe('drm')
        ->and($block['kind'])->toBe('modifier_list')
        ->and($block['title'])->toBe('< enemy dr by at least 3 (by at least 2 if non-illuminated ATTACKER at night)')
        ->and($block['columns'])->toBe([
            ['field' => 'value', 'label' => 'drm'],
            ['field' => 'label', 'label' => 'Cause'],
        ])
        ->and($block['entries'])->toHaveCount(10);

    $values = [];
    foreach ($block['entries'] as $entry) {
        $values[$entry['label']] = $entry['value'];
    }

    expect($values)->toBe([
        'Cavalry, vehicle, pillbox' => '+2',
        'Above Bank counter' => '+2',
        'BU or Stunned (each)' => '+1',
        'CX, Broken, Pinned (each)' => '+1',
        'Lax, Berserk (each)' => '+1',
        'Above Panji Counter' => '+1',
        'ATTACKER in Jungle, Kunai, Bamboo' => '+1',
        'Leadership if not alone' => '+x',
        'Stealthy' => '-1',
        'Concealed' => '-2',
    ]);
});

test('committed IFT YAML compiles to canonical table JSON with grid and separate modifier blocks', function (): void {
    $tables = (new TableSourceCompiler())->compilePath(base_path('resources/tables/asl/ift.yaml'));

    expect($tables)->toHaveCount(1);

    $table = $tables[0];
    expect($table['slug'])->toBe('ift')
        ->and($table['name'])->toBe('A7 Infantry Fire Table (IFT)')
        ->and($table['content']['title'])->toBe('[color:red]A7[/color] INFANTRY FIRE TABLE (IFT)');

    $notes = collect($table['content']['notes'])->keyBy('id');
    expect($notes)->toHaveCount(23)
        ->and($notes['flame-ft'])->toBe([
            'id' => 'flame-ft',
            'marker' => '•',
            'text' => 'Original FT DR causes P. Flame creation ({{L:B.25.1.2#B25.12}}); DR + EC ≥ Kindling # = Flame.',
            'style' => 'red',
        ])
        ->and($notes['wooden-rubble'])->toMatchArray(['marker' => '•'])
        ->and($notes['wooden-rubble'])->not->toHaveKey('style')
        ->and($notes['minefield-removed']['style'])->toBe('blue')
        ->and($notes['minefield-reduced'])->toMatchArray(['marker' => '‡', 'style' => 'green'])
        ->and($notes['shellhole'])->toMatchArray(['marker' => '•', 'style' => 'green'])
        ->and($notes['at-mine-eliminated'])->toMatchArray(['marker' => '•', 'style' => 'orange'])
        ->and($notes['at-mine-immobilized'])->toMatchArray(['marker' => '‡', 'style' => 'orange'])
        ->and($notes['canister-firepower'])->not->toHaveKey('marker')
        ->and($notes['fn-a'])->toMatchArray(['marker' => 'a', 'text' => 'Not applicable to ordnance'])
        ->and($notes['fn-f'])->toMatchArray(['marker' => 'f', 'text' => 'FFMO/FFNAM not allowed'])
        ->and($notes['defender-tem-exception']['text'])->toContain('{{L:A.22.2#A22.2}}');

    $blocks = $table['content']['blocks'];
    expect(array_column($blocks, 'id'))->toBe(['matrix', 'fp-modifiers', 'drm'])
        ->and(array_column($blocks, 'kind'))->toBe(['grid', 'modifier_list', 'modifier_list']);

    $grid = $blocks[0];
    expect($grid['columns'])->toBe(['fp1', 'fp2', 'fp4', 'fp6', 'fp8', 'fp12', 'fp16', 'fp20', 'fp24', 'fp30', 'fp36'])
        ->and($grid['header'])->toHaveCount(5)
        ->and($grid['rows'])->toHaveCount(16)
        ->and($grid['header'][0]['label'])->toBe('')
        ->and($grid['header'][1]['cells'][3])->toBe(['col' => 'fp36', 'value' => 'A-T Mine', 'style' => 'orange'])
        ->and($grid['header'][3]['label'])->toBe('DR/FP')
        ->and($grid['header'][4]['label'])->toBe('★Vehicle');

    $minefieldsCell = null;
    foreach ($grid['header'] as $headerRow) {
        foreach ($headerRow['cells'] as $cell) {
            if ($cell['value'] === 'A-P Minefields') {
                $minefieldsCell = $cell;
            }
        }
    }

    expect($minefieldsCell)->toBe(['col' => 'fp6', 'value' => 'A-P Minefields', 'span' => 3]);

    foreach ($grid['rows'] as $row) {
        expect($row['cells'])->toHaveCount(11);
    }

    $rows = collect($grid['rows'])->keyBy('id');
    expect($rows['dr-le-0']['label'])->toBe('≤ 0')
        ->and($rows['dr-le-0']['cells'])->toBe(['1KIA', '2KIA', '2KIA', '3KIA', '3KIA', '3KIA', '4KIA', '4KIA', '5KIA', '6KIA', '7KIA'])
        ->and($rows['dr-2']['cells'][1])->toBe(['value' => 'K/1', 'refs' => ['flame-ft']])
        ->and($rows['dr-2']['cells'][3])->toBe(['value' => '1KIA', 'refs' => ['wooden-rubble', 'flame-heat', 'flame-ft']])
        ->and($rows['dr-2']['cells'][10])->toBe([
            'value' => '5KIA',
            'refs' => ['shellhole', 'minefield-removed', 'rubble', 'flame-heat', 'flame-ft', 'at-mine-eliminated'],
        ])
        ->and($rows['dr-7']['cells'][10])->toBe([
            'value' => 'K/4',
            'refs' => ['minefield-reduced', 'flame-ft', 'at-mine-immobilized'],
        ])
        ->and($rows['dr-ge-15']['label'])->toBe('≥ 15')
        ->and($rows['dr-ge-15']['cells'][10])->toBe(['value' => 'PTC', 'refs' => ['at-mine-immobilized']]);

    $fp = $blocks[1];
    $drm = $blocks[2];
    expect($fp['title'])->toBe('IFT FP MODIFIERS')
        ->and($fp['columns'])->toBe([
            ['field' => 'label', 'label' => 'Modifier'],
            ['field' => 'value', 'label' => 'FP'],
        ])
        ->and($fp['entries'])->toHaveCount(32)
        ->and($drm['title'])->toBe('IFT DRM')
        ->and($drm['columns'])->toBe([
            ['field' => 'label', 'label' => 'Modifier'],
            ['field' => 'value', 'label' => 'DRM'],
        ])
        ->and($drm['entries'])->toHaveCount(30);

    $fpEntries = collect($fp['entries'])->keyBy('id');
    $drmEntries = collect($drm['entries'])->keyBy('id');
    expect($fpEntries['area-fire'])->toBe([
        'id' => 'area-fire',
        'label' => 'Area Fire ({{L:A.7.2.3#A7.23}}); each',
        'value' => '×1/2',
        'refs' => ['fn-a'],
    ])
        ->and($fpEntries['area-fire-pinned']['refs'])->toBe(['fn-b', 'fn-c'])
        ->and($fpEntries['cowering']['value'])->toBe('one (Inexperienced: two) “standard” column(s) to left')
        ->and($drmEntries['hazardous-movement']['refs'])->toBe(['fn-a', 'fn-f'])
        ->and($drmEntries['hazardous-rubble-clearance']['label'])->toBe(
            '• Rubble/Flame/Roadblock Clearance ({{L:B.24.7.1-B.24.7.2#B24.71-.72}}; {{L:B.24.7.6#B24.76}})',
        )
        ->and($drmEntries['set-dc'])->toBe([
            'id' => 'set-dc',
            'label' => 'Set DC ({{L:A.23.7.1#A23.71}}) (& no TEM)',
            'value' => '-3',
        ])
        ->and($drmEntries['defenders-tem']['refs'])->toBe(['fn-a', 'fn-e', 'defender-tem-exception'])
        ->and($drmEntries['thrown-dc']['value'])->toBe('(+3 vs Thrower) +2');
});

test('committed To Hit YAML compiles one document with C3-C6 blocks, contexts, and picker metadata', function (): void {
    $tables = (new TableSourceCompiler())->compilePath(base_path('resources/tables/asl/to-hit.yaml'));

    expect($tables)->toHaveCount(1);

    $table = $tables[0];
    expect($table['slug'])->toBe('to-hit')
        ->and($table['name'])->toBe('C3–C6 To Hit Table')
        ->and(array_keys($table['content']))->toBe(['title', 'notes', 'contexts', 'blocks'])
        ->and($table['content']['title'])->toBe('C3–C6 To Hit Table');

    $notes = collect($table['content']['notes'])->keyBy('id');
    expect($notes)->toHaveCount(8)
        ->and($notes['na-area'])->toBe(['id' => 'na-area', 'marker' => '†', 'text' => 'NA when using Area Target Type.', 'style' => 'red'])
        ->and($notes['aerial'])->toMatchArray(['marker' => '@', 'style' => 'indigo'])
        ->and($notes['latw'])->toMatchArray(['marker' => 'l', 'style' => 'green'])
        ->and($notes['atr-mg-black'])->toMatchArray(['marker' => '•', 'style' => 'red'])
        ->and($notes['hull-hit'])->toMatchArray(['marker' => 'HH', 'style' => 'red'])
        ->and($notes['na-non-mortar-sw'])->toMatchArray(['marker' => 'g', 'style' => 'indigo'])
        ->and($notes['na-sw'])->toMatchArray(['marker' => 's', 'style' => 'fuchsia'])
        ->and($notes['area-red-only']['text'])->toContain('{{L:C.3.3#C3.3}}');

    $contexts = collect($table['content']['contexts'])->keyBy('id');
    expect(array_column($table['content']['contexts'], 'id'))->toBe(['target-type', 'range-band', 'th-color', 'turret-type'])
        ->and(array_column($contexts['target-type']['choices'], 'value'))->toBe(['vehicle', 'infantry', 'area'])
        ->and(array_column($contexts['range-band']['choices'], 'value'))->toBe([
            'range-0-6',
            'range-7-12',
            'range-13-18',
            'range-19-24',
            'range-25-30',
            'range-31-36',
            'range-37-42',
            'range-43-48',
            'range-49-54',
            'range-over-54',
        ])
        ->and($contexts['range-band']['choices'][0])->toBe(['value' => 'range-0-6', 'label' => '0-6', 'min' => 0, 'max' => 6])
        ->and($contexts['range-band']['choices'][9])->toBe(['value' => 'range-over-54', 'label' => '> 54', 'min' => 55])
        ->and(array_column($contexts['th-color']['choices'], 'value'))->toBe(['black', 'red'])
        ->and(array_column($contexts['turret-type']['choices'], 'value'))->toBe(['t', 'st', 'nt']);

    $blocks = $table['content']['blocks'];
    expect(array_column($blocks, 'id'))->toBe(['c3-to-hit', 'c4-gun-ammo', 'c5-firer-drm', 'c6-target-drm'])
        ->and(array_column($blocks, 'kind'))->toBe(['grid', 'grid', 'modifier_list', 'modifier_list'])
        ->and($blocks[0]['title'])->toBe('[color:red]C3[/color] TO HIT TABLE')
        ->and($blocks[1]['title'])->toBe('[color:red]C4[/color] GUN & AMMO BASIC TO HIT NUMBER MODIFICATIONS')
        ->and($blocks[2]['title'])->toBe('[color:red]C5[/color] FIRER-BASED HIT DETERMINATION DRM')
        ->and($blocks[3]['title'])->toBe('[color:red]C6[/color] TARGET-BASED HIT DETERMINATION DRM');

    $c3 = $blocks[0];
    expect($c3['columns'])->toBe([
        'range-0-6',
        'range-7-12',
        'range-13-18',
        'range-19-24',
        'range-25-30',
        'range-31-36',
        'range-37-42',
        'range-43-48',
        'range-49-54',
        'range-over-54',
    ])
        ->and($c3['header'][0]['label'])->toBe('TARGET TYPE/RANGE')
        ->and(array_column($c3['rows'], 'id'))->toBe(['vehicle', 'infantry', 'area']);
    $c3Rows = collect($c3['rows'])->keyBy('id');
    expect($c3Rows['vehicle']['refs'])->toBe(['atr-mg-black'])
        ->and($c3Rows['vehicle']['cells'][0])->toBe(['parts' => [
            ['key' => 'black', 'value' => 10],
            ['key' => 'red', 'value' => 10, 'style' => 'red'],
        ]])
        ->and($c3Rows['vehicle']['cells'][9])->toBe(['parts' => [
            ['key' => 'black', 'value' => 2],
            ['key' => 'red', 'value' => 0, 'style' => 'red'],
        ]])
        ->and($c3Rows['infantry']['cells'][0])->toBe(['parts' => [
            ['key' => 'black', 'value' => 8],
            ['key' => 'red', 'value' => 8, 'style' => 'red'],
        ]])
        ->and($c3Rows['infantry']['cells'][9])->toBe(['parts' => [
            ['key' => 'black', 'value' => -1],
            ['key' => 'red', 'value' => -2, 'style' => 'red'],
        ]])
        ->and($c3Rows['area']['cells'][2])->toBe(['parts' => [
            ['key' => 'red', 'value' => 8, 'style' => 'red'],
        ]])
        ->and($c3Rows['area']['cells'][9])->toBe(['parts' => [
            ['key' => 'red', 'value' => 5, 'style' => 'red'],
        ]]);

    $c4 = $blocks[1];
    expect(array_column($c4['rows'], 'id'))->toBe([
        'barrel-short',
        'barrel-long',
        'barrel-extra-long',
        'ammo-apds-apcr',
        'smoke',
        'caliber-57mm',
        'caliber-40mm',
    ]);
    $c4Rows = collect($c4['rows'])->keyBy('id');
    foreach ($c4['rows'] as $row) {
        expect($row['picker'])->toBe(['type' => 'context_lookup', 'context' => 'range-band']);
    }

    expect($c4Rows['barrel-extra-long']['cells'])->toBe([0, 0, 1, 1, 2, 2, 2, 2, 2, 2])
        ->and($c4Rows['smoke']['cells'])->toBe([2, 2, 0, 0, 0, 0, 0, 0, 0, 0])
        ->and($c4Rows['caliber-57mm']['cells'])->toBe([0, 0, -1, -1, -2, -2, -3, -3, -4, -4])
        ->and($c4Rows['caliber-40mm']['cells'])->toBe([0, 0, -1, -1, -1, -1, -1, -1, -1, -1]);

    $c5 = collect($blocks[2]['entries'])->keyBy('id');
    expect($blocks[2]['entries'])->toHaveCount(23)
        ->and($c5['case-a-first-hexspine']['picker'])->toBe([
            'type' => 'context_lookup',
            'context' => 'turret-type',
            'values' => ['t' => 1, 'st' => 2, 'nt' => 3],
        ])
        ->and($c5['case-a-first-hexspine']['refs'])->toBe(['na-sw'])
        ->and($c5['case-a-additional-hexspine']['picker'])->toBe(['type' => 'quantity', 'per_unit' => 1])
        ->and($c5['case-b-afph']['picker']['type'])->toBe('choice')
        ->and($c5['case-c-bounding-firer']['picker']['options'][0])->toBe(['id' => 'stabilized', 'label' => 'Stabilized (+3 total)', 'value' => 3])
        ->and($c5['case-d-pinned']['picker'])->toBe(['type' => 'fixed', 'value' => 2])
        ->and($c5['case-c4-motion-firer'])->not->toHaveKey('picker')
        ->and($c5['case-g-deliberate-immobilization']['refs'])->toBe(['latw', 'hull-hit'])
        ->and($c5['leadership'])->not->toHaveKey('picker');

    $c6 = collect($blocks[3]['entries'])->keyBy('id');
    expect($blocks[3]['entries'])->toHaveCount(19)
        ->and($c6['case-j-moving']['picker'])->toBe(['type' => 'fixed', 'value' => 2])
        ->and($c6['case-j-moving']['refs'])->toBe(['aerial', 'latw'])
        ->and($c6['case-l-point-blank']['picker']['options'])->toBe([
            ['id' => 'two-hex-range', 'label' => '2-hex range (-1)', 'value' => -1],
            ['id' => 'one-hex-range', 'label' => '1-hex range (-2)', 'value' => -2],
        ])
        ->and($c6['case-n-acquired']['refs'])->toBe(['na-non-mortar-sw'])
        ->and($c6['case-p-target-size']['picker']['options'])->toHaveCount(5)
        ->and($c6['case-q-tem']['picker'])->toBe(['type' => 'quantity', 'per_unit' => 1])
        ->and($c6['vs-overstacked-personnel']['picker'])->toBe(['type' => 'quantity', 'per_unit' => -1]);
});

test('committed To Hit YAML compiles canonically to the committed frontend fixture', function (): void {
    $compiler = new TableSourceCompiler();
    $tables = $compiler->compilePath(base_path('resources/tables/asl/to-hit.yaml'));

    expect($tables)->toHaveCount(1);

    $fixturePath = base_path('../frontend/src/__tests__/fixtures/to-hit-table.json');
    expect(is_file($fixturePath))->toBeTrue();

    $fixtureJson = (string) file_get_contents($fixturePath);
    $expectedJson = json_encode(
        $tables[0],
        JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
    )."\n";

    expect($fixtureJson)->toBe($expectedJson)
        ->and(json_decode($fixtureJson, true))->toBe($tables[0]);
});

test('compiles a directory of YAML sources sorted by slug with canonical key order', function (): void {
    $dir = sys_get_temp_dir().'/table_sources_'.uniqid('', true);
    mkdir($dir, 0o755, true);

    writeTableSource($dir.'/z.yaml', [...portableTableSource(), 'slug' => 'zeta', 'name' => 'Zeta']);
    writeTableSource($dir.'/a.yml', portableTableSource());

    $compiler = new TableSourceCompiler();
    $tables = $compiler->compilePath($dir);
    $json = $compiler->encode($tables);

    expect(array_column($tables, 'slug'))->toBe(['portable', 'zeta'])
        ->and($json)->toBe($compiler->encode($compiler->compilePath($dir)))
        ->and(str_ends_with($json, "\n"))->toBeTrue()
        ->and($json)->toContain('"slug": "portable"')
        ->and(json_decode($json, true))->toBe($tables);

    unlink($dir.'/z.yaml');
    unlink($dir.'/a.yml');
    rmdir($dir);
});

test('canonicalizes optional keys and grid shapes', function (): void {
    $dir = sys_get_temp_dir().'/table_sources_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    writeTableSource($dir.'/grid.yaml', [
        'slug' => 'grid-table',
        'name' => 'Grid Table',
        'title' => 'Grid Table',
        'notes' => [
            ['id' => 'note-a', 'marker' => '*', 'text' => 'Note text'],
        ],
        'blocks' => [
            [
                'id' => 'grid',
                'kind' => 'grid',
                'title' => 'Grid',
                'columns' => ['col-a', 'col-b'],
                'header' => [
                    ['id' => 'head-1', 'label' => 'DR', 'cells' => [
                        ['col' => 'col-a', 'value' => 1, 'refs' => [], 'span' => 2],
                    ]],
                ],
                'rows' => [
                    ['id' => 'row-1', 'label' => 0, 'cells' => [
                        'plain',
                        ['value' => 2, 'refs' => ['note-a'], 'style' => 'red'],
                    ]],
                ],
            ],
        ],
    ]);

    $table = (new TableSourceCompiler())->compilePath($dir)[0];

    expect($table['content']['notes'])->toBe([
        ['id' => 'note-a', 'marker' => '*', 'text' => 'Note text'],
    ])
        ->and($table['content']['blocks'][0]['header'])->toBe([
            ['id' => 'head-1', 'label' => 'DR', 'cells' => [
                ['col' => 'col-a', 'value' => 1, 'span' => 2],
            ]],
        ])
        ->and($table['content']['blocks'][0]['rows'][0]['cells'])->toBe([
            'plain',
            ['value' => 2, 'style' => 'red', 'refs' => ['note-a']],
        ]);

    unlink($dir.'/grid.yaml');
    rmdir($dir);
});

test('compiles context inputs, picker metadata, row refs, and multi-part cells canonically', function (): void {
    $dir = sys_get_temp_dir().'/table_sources_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    writeTableSource($dir.'/picker.yaml', [
        'slug' => 'picker-table',
        'name' => 'Picker Table',
        'title' => 'Picker Table',
        'notes' => [['id' => 'night', 'marker' => '†', 'text' => 'Night note']],
        'contexts' => [
            [
                'id' => 'range-band',
                'label' => 'Range band',
                'type' => 'choice',
                'choices' => [
                    ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
                    ['value' => 'band-b', 'label' => 'B', 'min' => 7],
                ],
            ],
            ['id' => 'count', 'label' => 'Count', 'type' => 'number', 'min' => 0],
        ],
        'blocks' => [
            [
                'id' => 'drm',
                'kind' => 'modifier_list',
                'title' => 'Modifiers',
                'columns' => [
                    ['field' => 'label', 'label' => 'Modifier'],
                    ['field' => 'value', 'label' => 'DRM'],
                ],
                'entries' => [
                    ['id' => 'fixed', 'label' => 'Fixed', 'value' => 1, 'picker' => ['type' => 'fixed', 'value' => 1]],
                    ['id' => 'choice', 'label' => 'Choice', 'value' => '+1/+2', 'picker' => [
                        'type' => 'choice',
                        'options' => [['id' => 'one', 'label' => '+1', 'value' => 1]],
                    ]],
                    ['id' => 'quantity', 'label' => 'Quantity', 'value' => 'each', 'picker' => ['type' => 'quantity', 'per_unit' => 2]],
                    ['id' => 'lookup', 'label' => 'Lookup', 'value' => '+1/+2', 'refs' => [], 'picker' => [
                        'type' => 'context_lookup',
                        'context' => 'range-band',
                        'values' => ['band-a' => 1, 'band-b' => 2],
                    ]],
                ],
            ],
            [
                'id' => 'grid',
                'kind' => 'grid',
                'title' => 'Grid',
                'columns' => ['band-a', 'band-b'],
                'header' => [['label' => 'R', 'cells' => [['col' => 'band-a', 'value' => 'A']]]],
                'rows' => [
                    [
                        'id' => 'lookup-row',
                        'label' => 'Row',
                        'refs' => ['night'],
                        'style' => 'orange',
                        'picker' => ['type' => 'context_lookup', 'context' => 'range-band'],
                        'cells' => [1, 2],
                    ],
                    [
                        'id' => 'parts-row',
                        'label' => 'Parts',
                        'cells' => [
                            ['parts' => [
                                ['key' => 'black', 'value' => 1],
                                ['key' => 'red', 'value' => 2, 'style' => 'red', 'refs' => ['night']],
                            ]],
                            ['value' => 3, 'style' => 'blue', 'refs' => ['night']],
                        ],
                    ],
                ],
            ],
        ],
    ]);

    $table = (new TableSourceCompiler())->compilePath($dir)[0];

    expect($table['content']['contexts'])->toBe([
        [
            'id' => 'range-band',
            'label' => 'Range band',
            'type' => 'choice',
            'choices' => [
                ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
                ['value' => 'band-b', 'label' => 'B', 'min' => 7],
            ],
        ],
        ['id' => 'count', 'label' => 'Count', 'type' => 'number', 'min' => 0],
    ])
        ->and($table['content']['blocks'][0]['entries'][0]['picker'])->toBe(['type' => 'fixed', 'value' => 1])
        ->and($table['content']['blocks'][0]['entries'][1]['picker'])->toBe([
            'type' => 'choice',
            'options' => [['id' => 'one', 'label' => '+1', 'value' => 1]],
        ])
        ->and($table['content']['blocks'][0]['entries'][2]['picker'])->toBe(['type' => 'quantity', 'per_unit' => 2])
        ->and($table['content']['blocks'][0]['entries'][3])->toBe([
            'id' => 'lookup',
            'label' => 'Lookup',
            'value' => '+1/+2',
            'picker' => [
                'type' => 'context_lookup',
                'context' => 'range-band',
                'values' => ['band-a' => 1, 'band-b' => 2],
            ],
        ])
        ->and($table['content']['blocks'][1]['rows'][0])->toBe([
            'id' => 'lookup-row',
            'label' => 'Row',
            'cells' => [1, 2],
            'refs' => ['night'],
            'style' => 'orange',
            'picker' => ['type' => 'context_lookup', 'context' => 'range-band'],
        ])
        ->and($table['content']['blocks'][1]['rows'][1]['cells'])->toBe([
            ['parts' => [
                ['key' => 'black', 'value' => 1],
                ['key' => 'red', 'value' => 2, 'style' => 'red', 'refs' => ['night']],
            ]],
            ['value' => 3, 'style' => 'blue', 'refs' => ['night']],
        ]);

    unlink($dir.'/picker.yaml');
    rmdir($dir);
});

test('rejects invalid table sources with clear errors', function (): void {
    $compiler = new TableSourceCompiler();

    expect(fn (): array => $compiler->compilePath('/tmp/definitely-missing-table-source.yaml'))
        ->toThrow(DomainException::class, 'Table source not found');

    $emptyDir = sys_get_temp_dir().'/empty_table_sources_'.uniqid('', true);
    mkdir($emptyDir, 0o755, true);
    expect(fn (): array => $compiler->compilePath($emptyDir))
        ->toThrow(DomainException::class, 'No YAML table sources found');
    rmdir($emptyDir);

    $dir = sys_get_temp_dir().'/bad_table_sources_'.uniqid('', true);
    mkdir($dir, 0o755, true);

    $badYaml = $dir.'/parse.yaml';
    file_put_contents($badYaml, "slug: [unclosed\n");
    expect(fn (): array => $compiler->compilePath($badYaml))
        ->toThrow(DomainException::class, 'Could not parse YAML table source');

    $parserDir = $dir.'/parser';
    mkdir($parserDir);
    file_put_contents($parserDir.'/invalid.yaml', "- not a mapping\n");
    expect(fn (): array => $compiler->compilePath($parserDir))
        ->toThrow(DomainException::class, 'Invalid table source');

    $invalidDir = $dir.'/invalid';

    $cases = [
        'unknown-key' => [
            [...portableTableSource(), 'extra' => true],
            'unknown key "extra"',
        ],
        'missing-slug' => [
            (function (): array {
                $source = portableTableSource();
                unset($source['slug']);

                return $source;
            })(),
            'slug is required',
        ],
        'bad-slug' => [
            [...portableTableSource(), 'slug' => 'Bad Slug'],
            'slug must be a kebab-case id',
        ],
        'missing-name' => [
            (function (): array {
                $source = portableTableSource();
                unset($source['name']);

                return $source;
            })(),
            'name is required',
        ],
        'empty-name' => [
            [...portableTableSource(), 'name' => ''],
            'name must be a non-empty string',
        ],
        'missing-title' => [
            (function (): array {
                $source = portableTableSource();
                unset($source['title']);

                return $source;
            })(),
            'title is required',
        ],
        'missing-blocks' => [
            (function (): array {
                $source = portableTableSource();
                unset($source['blocks']);

                return $source;
            })(),
            'blocks is required',
        ],
        'unknown-note-ref' => [
            tableSourceWithContent([
                'title' => 'Broken Table',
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
                        'label' => 'One',
                        'value' => '+1',
                        'refs' => ['missing'],
                    ]],
                ]],
            ]),
            'references unknown note "missing"',
        ],
        'broken-token' => [
            tableSourceWithContent([
                'title' => 'Broken Table',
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
                    ]],
                ]],
            ]),
            'malformed rule token',
        ],
        'unknown-context' => [
            [
                ...portableTableSource(),
                'contexts' => [],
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
                        'label' => 'One',
                        'value' => '+1',
                        'picker' => [
                            'type' => 'context_lookup',
                            'context' => 'missing',
                            'values' => ['a' => 1],
                        ],
                    ]],
                ]],
            ],
            'references unknown context "missing"',
        ],
        'bounded-range-gap' => [
            [
                ...portableTableSource(),
                'contexts' => [[
                    'id' => 'range-band',
                    'label' => 'Range',
                    'type' => 'choice',
                    'choices' => [
                        ['value' => 'band-a', 'label' => 'A', 'min' => 0, 'max' => 6],
                        ['value' => 'band-b', 'label' => 'B', 'min' => 8, 'max' => 12],
                    ],
                ]],
            ],
            'must be 7 to avoid a gap',
        ],
        'invalid-picker-value' => [
            [
                ...portableTableSource(),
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
                        'label' => 'One',
                        'value' => '+1',
                        'picker' => ['type' => 'fixed', 'value' => '1'],
                    ]],
                ]],
            ],
            'picker.value must be an integer',
        ],
    ];

    mkdir($invalidDir);
    foreach ($cases as $name => [$source, $expected]) {
        $file = $invalidDir.'/'.$name.'.yaml';
        writeTableSource($file, $source);
        expect(fn (): array => $compiler->compilePath($file))
            ->toThrow(DomainException::class, $expected);
    }

    $duplicateDir = $dir.'/duplicate';
    mkdir($duplicateDir);
    writeTableSource($duplicateDir.'/a.yaml', portableTableSource());
    writeTableSource($duplicateDir.'/b.yaml', portableTableSource());
    expect(fn (): array => $compiler->compilePath($duplicateDir))
        ->toThrow(DomainException::class, 'Duplicate table slug "portable"');

    foreach (glob($dir.'/{,*/}*.{yaml,yml}', GLOB_BRACE) ?: [] as $file) {
        unlink($file);
    }

    foreach ([$parserDir, $invalidDir, $duplicateDir, $dir] as $cleanupDir) {
        if (is_dir($cleanupDir)) {
            rmdir($cleanupDir);
        }
    }
});

test('tables:compile defaults to committed ASL sources and the ignored tables artifact', function (): void {
    artisan('tables:compile')
        ->assertSuccessful()
        ->expectsOutputToContain('Compiled 3 table(s)');

    $output = base_path('data/asl/asl_tables.json');
    expect(is_file($output))->toBeTrue();

    $decoded = json_decode((string) file_get_contents($output), true);
    expect($decoded)->toHaveCount(3)
        ->and(array_column($decoded, 'slug'))->toBe(['ambush', 'ift', 'to-hit']);
});

test('tables:compile writes canonical JSON and fails clearly on invalid input', function (): void {
    $dir = sys_get_temp_dir().'/table_cmd_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    $source = $dir.'/portable.yaml';
    $output = $dir.'/nested/out.json';
    writeTableSource($source, portableTableSource());

    artisan('tables:compile', ['source' => $source, '--output' => $output])
        ->assertSuccessful()
        ->expectsOutputToContain('Compiled 1 table(s)');

    expect(is_file($output))->toBeTrue();
    $first = file_get_contents($output);
    $decoded = json_decode($first, true);
    expect($decoded)->toHaveCount(1)
        ->and($decoded[0]['slug'])->toBe('portable');

    artisan('tables:compile', ['source' => $source, '--output' => $output])
        ->assertSuccessful();
    expect(file_get_contents($output))->toBe($first);

    $bad = $dir.'/bad.yaml';
    writeTableSource($bad, [...portableTableSource(), 'slug' => 'Bad Slug']);
    artisan('tables:compile', ['source' => $bad, '--output' => $output])
        ->assertFailed()
        ->expectsOutputToContain('slug must be a kebab-case id');

    unlink($source);
    unlink($bad);
    unlink($output);
    rmdir($dir.'/nested');
    rmdir($dir);
});
