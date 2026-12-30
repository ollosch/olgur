<?php

declare(strict_types=1);

namespace Tests\Support;

final class GameImportFixtures
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public static function simpleRules(): array
    {
        return [
            ['number' => 'A', 'title' => 'Section A', 'content' => null, 'children' => [
                ['number' => 'A.1', 'title' => 'Rule A.1', 'content' => 'Content A.1', 'children' => []],
            ]],
            ['number' => 'B', 'title' => 'Section B', 'content' => 'Content B', 'children' => []],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function simpleIndex(): array
    {
        return [
            ['term' => 'Alpha', 'definition' => 'The first', 'notes' => null, 'links' => ['A.1'], 'references' => [], 'children' => []],
            ['term' => 'Beta', 'definition' => 'The second', 'notes' => null, 'links' => [], 'references' => [], 'children' => []],
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function coreModule(array $overrides = []): array
    {
        return [
            'type' => 'core',
            'name' => 'Core',
            'slug' => 'core',
            'path' => 'rules.json',
            'index' => 'idx.json',
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function module(array $overrides = []): array
    {
        return [
            'type' => 'module',
            'name' => 'Expansion',
            'slug' => 'exp',
            'path' => 'exp.json',
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function rule(string $number = '1', array $overrides = []): array
    {
        return [
            'number' => $number,
            'title' => 'Rule '.$number,
            'content' => null,
            'children' => [],
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function indexEntry(string $term, array $overrides = []): array
    {
        return [
            'term' => $term,
            'definition' => 'Definition.',
            'notes' => null,
            'links' => [],
            'references' => [],
            'children' => [],
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function vehicle(string $id = '2001', array $overrides = []): array
    {
        return [
            'id' => $id,
            'name' => 'PzKpfw IB',
            'nation' => 'german',
            'type' => 'Tt',
            ...$overrides,
        ];
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    public static function ordnance(string $id = '1001', array $overrides = []): array
    {
        return [
            'id' => $id,
            'name' => '5cm leGrW 36',
            'nation' => 'german',
            'type' => 'MTR',
            ...$overrides,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function table(string $slug = 'ift', string $name = 'Infantry Fire Table', ?array $content = null): array
    {
        return [
            'slug' => $slug,
            'name' => $name,
            'content' => $content ?? self::portableTableContent(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function portableTableContent(): array
    {
        return [
            'title' => 'Portable Table',
            'notes' => [],
            'buckets' => [
                ['id' => 'drm', 'label' => 'DRM', 'type' => 'additive'],
            ],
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
                        ['id' => 'one', 'label' => 'One', 'value' => '+1', 'bucket' => 'drm', 'amount' => 1],
                    ],
                ],
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function portableSop(): array
    {
        return [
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
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function portableFormationRoster(): array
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
}
