<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\GameDatumVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Module;
use App\Models\Rule;
use App\Models\RuleVersion;

test('content entity type descriptors expose wire values and metadata', function (
    ContentEntityType $type,
    string $value,
    string $modelClass,
    string $versionModelClass,
    array $backEditFields,
): void {
    expect($type->value)->toBe($value)
        ->and($type->modelClass())->toBe($modelClass)
        ->and($type->versionModelClass())->toBe($versionModelClass)
        ->and($type->backEditFields())->toBe($backEditFields);
})->with([
    'rule' => [
        ContentEntityType::Rule,
        'rule',
        Rule::class,
        RuleVersion::class,
        ['content' => 'string'],
    ],
    'index entry' => [
        ContentEntityType::IndexEntry,
        'index_entry',
        IndexEntry::class,
        IndexEntryVersion::class,
        ['definition' => 'string', 'notes' => 'string'],
    ],
    'game data' => [
        ContentEntityType::GameDatum,
        'game_datum',
        GameDatum::class,
        GameDatumVersion::class,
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
