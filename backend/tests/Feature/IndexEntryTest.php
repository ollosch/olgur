<?php

declare(strict_types=1);

use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

test('an index entry can be created with factory defaults', function (): void {
    $entry = IndexEntry::factory()->create();

    expect($entry->id)->toBeString()
        ->and($entry->module_id)->toBeString()
        ->and($entry->parent_id)->toBeNull()
        ->and($entry->term)->toBeString()
        ->and($entry->definition)->toBeString()
        ->and($entry->relations)->toBeArray();
});

test('index entry uses ulid primary key', function (): void {
    $entry = IndexEntry::factory()->create();

    expect($entry->id)->toBeString()->toHaveLength(26);
});

test('index entry relations is cast to array', function (): void {
    $entry = IndexEntry::factory()->create(['relations' => ['rule_refs' => ['A.1', 'B.2'], 'see_also' => ['DR', 'TEM']]]);

    expect($entry->relations)->toBeArray()->toBe(['rule_refs' => ['A.1', 'B.2'], 'see_also' => ['DR', 'TEM']]);
});

test('index entry belongs to a module', function (): void {
    $module = Module::factory()->create();
    $entry = IndexEntry::factory()->for($module)->create();

    expect($entry->module->id)->toBe($module->id);
});

test('index entry can have a parent entry', function (): void {
    $parent = IndexEntry::factory()->create();
    $child = IndexEntry::factory()->create(['parent_id' => $parent->id]);

    expect($child->parent->id)->toBe($parent->id);
});

test('index entry can have children', function (): void {
    $parent = IndexEntry::factory()->create();
    IndexEntry::factory()->count(3)->create(['parent_id' => $parent->id]);

    expect($parent->children)->toHaveCount(3);
});

test('index entry children are ordered by term', function (): void {
    $parent = IndexEntry::factory()->create();
    $charlie = IndexEntry::factory()->create(['parent_id' => $parent->id, 'term' => 'Charlie']);
    $alpha = IndexEntry::factory()->create(['parent_id' => $parent->id, 'term' => 'Alpha']);
    $bravo = IndexEntry::factory()->create(['parent_id' => $parent->id, 'term' => 'Bravo']);

    $children = $parent->children;

    expect($children->pluck('id')->all())->toBe([$alpha->id, $bravo->id, $charlie->id]);
});

test('index entry term is unique per module root parent', function (): void {
    $module = Module::factory()->create();
    IndexEntry::factory()->for($module)->create(['term' => 'Ambush']);

    expect(fn () => IndexEntry::factory()->for($module)->create(['term' => 'Ambush']))
        ->toThrow(QueryException::class);
});

test('index entry term is unique per parent', function (): void {
    $module = Module::factory()->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    IndexEntry::factory()->for($module)->create(['term' => 'Ambush', 'parent_id' => $parent->id]);

    expect(fn () => IndexEntry::factory()->for($module)->create(['term' => 'Ambush', 'parent_id' => $parent->id]))
        ->toThrow(QueryException::class);
});

test('same index entry term is allowed under different parents', function (): void {
    $module = Module::factory()->create();
    $parentA = IndexEntry::factory()->for($module)->create(['term' => 'Parent A']);
    $parentB = IndexEntry::factory()->for($module)->create(['term' => 'Parent B']);
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Shared']);
    $childA = IndexEntry::factory()->for($module)->create(['term' => 'Shared', 'parent_id' => $parentA->id]);
    $childB = IndexEntry::factory()->for($module)->create(['term' => 'Shared', 'parent_id' => $parentB->id]);

    expect($root->exists)->toBeTrue()
        ->and($childA->exists)->toBeTrue()
        ->and($childB->exists)->toBeTrue();
});

test('module has many index entries', function (): void {
    $module = Module::factory()->create();
    IndexEntry::factory()->for($module)->count(3)->create();

    expect($module->indexEntries)->toHaveCount(3)
        ->and($module->indexEntries->first())->toBeInstanceOf(IndexEntry::class);
});

test('deleting a module cascades to its index entries', function (): void {
    $module = Module::factory()->create();
    $entry = IndexEntry::factory()->for($module)->create();

    $module->delete();

    expect(IndexEntry::query()->find($entry->id))->toBeNull();
});

test('index entry create and update require parent_id and both relation lists', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $payload = [
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['relations.rule_refs']);
});
