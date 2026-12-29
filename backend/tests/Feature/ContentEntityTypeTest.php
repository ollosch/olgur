<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\GameDatumVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\RuleVersion;

test('content entity type cases expose the wire values', function (): void {
    expect(array_map(
        static fn (ContentEntityType $type): string => $type->value,
        ContentEntityType::cases(),
    ))->toBe(['rule', 'index_entry', 'game_datum']);
});

test('content entity type metadata is declared per kind', function (
    ContentEntityType $type,
    string $modelClass,
    string $versionModelClass,
    bool $isTree,
    string $label,
    array $backEditFields,
): void {
    expect($type->modelClass())->toBe($modelClass)
        ->and($type->versionModelClass())->toBe($versionModelClass)
        ->and($type->isTree())->toBe($isTree)
        ->and($type->label())->toBe($label)
        ->and($type->backEditFields())->toBe($backEditFields);
})->with([
    'rule' => [
        ContentEntityType::Rule,
        Rule::class,
        RuleVersion::class,
        true,
        'Rule',
        ['content' => 'string'],
    ],
    'index entry' => [
        ContentEntityType::IndexEntry,
        IndexEntry::class,
        IndexEntryVersion::class,
        true,
        'Index entry',
        ['definition' => 'string', 'notes' => 'string'],
    ],
    'game data' => [
        ContentEntityType::GameDatum,
        GameDatum::class,
        GameDatumVersion::class,
        false,
        'Game data',
        ['content' => 'array'],
    ],
]);

test('resolve finds the entity for every kind and returns null when missing', function (): void {
    $rule = Rule::factory()->create();
    $entry = IndexEntry::factory()->create();
    $datum = GameDatum::factory()->create();

    expect(ContentEntityType::Rule->resolve($rule->id)?->id)->toBe($rule->id)
        ->and(ContentEntityType::IndexEntry->resolve($entry->id)?->id)->toBe($entry->id)
        ->and(ContentEntityType::GameDatum->resolve($datum->id)?->id)->toBe($datum->id)
        ->and(ContentEntityType::Rule->resolve('missing'))->toBeNull();
});

test('draftSnapshot returns the rule snapshot fields', function (): void {
    $module = Module::factory()->create();
    $parent = Rule::factory()->for($module)->create();
    $rule = Rule::factory()->for($module)->create([
        'parent_id' => $parent->id,
        'number' => 'A.1',
        'title' => 'Movement',
        'content' => 'Move one hex.',
        'sort_order' => 7,
    ]);

    expect(ContentEntityType::Rule->draftSnapshot($rule))->toBe([
        'number' => 'A.1',
        'title' => 'Movement',
        'content' => 'Move one hex.',
        'parent_id' => $parent->id,
        'sort_order' => 7,
    ]);
});

test('draftSnapshot returns the index entry snapshot fields', function (): void {
    $module = Module::factory()->create();
    $entry = IndexEntry::factory()->for($module)->create([
        'parent_id' => null,
        'term' => 'Firepower',
        'definition' => 'Attack strength.',
        'notes' => 'See 1.1.',
        'relations' => ['rule_refs' => ['1.1']],
    ]);

    expect(ContentEntityType::IndexEntry->draftSnapshot($entry))->toBe([
        'term' => 'Firepower',
        'definition' => 'Attack strength.',
        'notes' => 'See 1.1.',
        'relations' => ['rule_refs' => ['1.1']],
        'parent_id' => null,
    ]);
});

test('draftSnapshot returns the game datum snapshot fields', function (): void {
    $module = Module::factory()->create();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => []],
    ]);

    expect(ContentEntityType::GameDatum->draftSnapshot($datum))->toBe([
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => []],
    ]);
});

test('releasedContent returns the ordered rule payload', function (): void {
    $module = Module::factory()->create();
    $version = ModuleVersion::factory()->for($module)->released()->create();
    $second = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'sort_order' => 20,
        'parent_id' => null,
    ]);
    $first = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'sort_order' => 10,
        'parent_id' => null,
    ]);

    expect(ContentEntityType::Rule->releasedContent($version))->toBe([
        [
            'id' => $first->id,
            'rule_id' => $first->rule_id,
            'module_id' => $module->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'number' => $first->number,
            'title' => $first->title,
            'content' => $first->content,
            'sort_order' => 10,
        ],
        [
            'id' => $second->id,
            'rule_id' => $second->rule_id,
            'module_id' => $module->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'number' => $second->number,
            'title' => $second->title,
            'content' => $second->content,
            'sort_order' => 20,
        ],
    ]);
});

test('releasedContent returns the ordered index payload', function (): void {
    $module = Module::factory()->create();
    $version = ModuleVersion::factory()->for($module)->released()->create();
    $zebra = IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'term' => 'Zebra',
        'parent_id' => null,
    ]);
    $alpha = IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'term' => 'Alpha',
        'parent_id' => null,
    ]);

    expect(ContentEntityType::IndexEntry->releasedContent($version))->toBe([
        [
            'id' => $alpha->id,
            'index_entry_id' => $alpha->index_entry_id,
            'module_id' => $module->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'term' => 'Alpha',
            'definition' => $alpha->definition,
            'notes' => $alpha->notes,
            'relations' => $alpha->relations,
        ],
        [
            'id' => $zebra->id,
            'index_entry_id' => $zebra->index_entry_id,
            'module_id' => $module->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'term' => 'Zebra',
            'definition' => $zebra->definition,
            'notes' => $zebra->notes,
            'relations' => $zebra->relations,
        ],
    ]);
});

test('releasedContent returns the game data payload', function (): void {
    $module = Module::factory()->create();
    $version = ModuleVersion::factory()->for($module)->released()->create();
    $datum = GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => GameDataType::Vehicle,
        'slug' => 'pzib',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ]);

    expect(ContentEntityType::GameDatum->releasedContent($version))->toBe([
        [
            'id' => $datum->id,
            'game_datum_id' => $datum->game_datum_id,
            'module_id' => $module->id,
            'module_version_id' => $version->id,
            'type' => 'vehicle',
            'name' => 'PzKpfw IB',
            'slug' => 'pzib',
            'content' => ['name' => 'PzKpfw IB'],
        ],
    ]);
});

test('releasedContent uses deterministic id tie-breakers and orders game data by type then slug', function (): void {
    $module = Module::factory()->create();
    $version = ModuleVersion::factory()->for($module)->released()->create();

    RuleVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'module_version_id' => $version->id,
        'sort_order' => 10,
    ]);
    RuleVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'module_version_id' => $version->id,
        'sort_order' => 10,
    ]);
    IndexEntryVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'module_version_id' => $version->id,
        'term' => 'Shared',
    ]);
    IndexEntryVersion::factory()->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'module_version_id' => $version->id,
        'term' => 'Shared',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => GameDataType::Vehicle,
        'slug' => 'alpha',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => GameDataType::Table,
        'slug' => 'zulu',
    ]);
    GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'type' => GameDataType::Table,
        'slug' => 'alpha',
    ]);

    expect(collect(ContentEntityType::Rule->releasedContent($version))->pluck('id')->all())->toBe([
        '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        '01ARZ3NDEKTSV4RRFFQ69G5FAM',
    ])->and(collect(ContentEntityType::IndexEntry->releasedContent($version))->pluck('id')->all())->toBe([
        '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        '01ARZ3NDEKTSV4RRFFQ69G5FAM',
    ])->and(collect(ContentEntityType::GameDatum->releasedContent($version))->map(
        fn (array $datum): string => $datum['type'].':'.$datum['slug'],
    )->all())->toBe(['table:alpha', 'table:zulu', 'vehicle:alpha']);
});
