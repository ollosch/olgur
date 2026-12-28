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

test('accepts nested table JSON without nested content validation', function (): void {
    $dir = sys_get_temp_dir().'/table_sources_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    writeTableSource($dir.'/trusted.yaml', [
        'slug' => 'trusted',
        'name' => 'Trusted Table',
        'title' => 'Trusted Table',
        'notes' => [['id' => 'Bad_ID', 'text' => 'See {{L:}}']],
        'contexts' => [[
            'id' => 'range-band',
            'label' => 'Range',
            'type' => 'choice',
            'choices' => [
                ['value' => 'Bad_Value', 'label' => 'A', 'min' => 0, 'max' => 6],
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
    ]);

    $table = (new TableSourceCompiler())->compilePath($dir)[0];

    expect($table['content']['notes'])->toBe([['id' => 'Bad_ID', 'text' => 'See {{L:}}']])
        ->and($table['content']['contexts'][0]['choices'][1]['min'])->toBe(8)
        ->and($table['content']['blocks'][0]['entries'][0])->toBe([
            'id' => 'one',
            'label' => 'See {{L:}}',
            'value' => '+1',
            'refs' => ['missing'],
            'picker' => ['type' => 'fixed', 'value' => '1'],
        ]);

    unlink($dir.'/trusted.yaml');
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

    $scalarPath = $dir.'/scalar.yaml';
    file_put_contents($scalarPath, "just a string\n");
    expect(fn (): array => $compiler->compilePath($scalarPath))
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
        ->expectsOutputToContain('Compiled 2 table(s)');

    $output = base_path('data/asl/asl_tables.json');
    expect(is_file($output))->toBeTrue();

    $decoded = json_decode((string) file_get_contents($output), true);
    expect($decoded)->toHaveCount(2)
        ->and(array_column($decoded, 'slug'))->toBe(['ambush', 'ift']);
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
