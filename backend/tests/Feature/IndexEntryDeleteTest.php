<?php

declare(strict_types=1);

use App\Enums\DraftChangeClassification;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;

function indexEntryDeleteUrl(System $system, Module $module, IndexEntry $entry): string
{
    return '/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id;
}

test('destroy with no children deletes the entry and records a delete change', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Ambush']);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry))
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);

    $change = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $entry->id)
        ->sole();

    expect($change->change_type)->toBe('delete')
        ->and($change->classification)->toBe(DraftChangeClassification::Semantic)
        ->and($change->content_before['term'])->toBe('Ambush')
        ->and($change->content_after)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(1);
});

test('destroy re_parent rejects index entry collisions without mutating content', function (?string $targetTerm): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $targetParent = $targetTerm === null
        ? null
        : IndexEntry::factory()->for($module)->create(['term' => $targetTerm]);
    $entry = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent?->id,
        'term' => 'Doomed',
    ]);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Duplicate',
    ]);
    $existing = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent?->id,
        'term' => 'Duplicate',
    ]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    assertDatabaseHas('index_entries', ['id' => $entry->id]);
    expect($entry->fresh()->parent_id)->toBe($targetParent?->id)
        ->and($child->fresh()->parent_id)->toBe($entry->id)
        ->and($existing->fresh()->parent_id)->toBe($targetParent?->id)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([
    'under a parent' => ['Target'],
    'at the root' => [null],
]);

test('destroy re_parent allows a child sharing the deleted entry term under a non-root parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $targetParent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    $entry = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent->id,
        'term' => 'Shared',
    ]);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Shared',
    ]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);
    expect($child->fresh()->parent_id)->toBe($targetParent->id);

    $entryChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $entry->id)
        ->sole();

    expect($entryChange->content_before['term'])->toBe('Shared');
});

test('destroy accepts a typo classification', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['classification' => 'typo'])
        ->assertNoContent();

    expect(ModuleDraftChange::query()->sole()->classification)->toBe(DraftChangeClassification::Typo);
});
