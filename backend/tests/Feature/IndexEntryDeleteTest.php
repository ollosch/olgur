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

// ── delete with no children ──────────────────────────────────────────────────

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

// ── re_parent mode ───────────────────────────────────────────────────────────

test('destroy re_parents direct children to the deleted entry parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $grandparent = IndexEntry::factory()->for($module)->create();
    $entry = IndexEntry::factory()->for($module)->create(['parent_id' => $grandparent->id]);
    $childA = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);
    $childB = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);

    expect($childA->fresh()->parent_id)->toBe($grandparent->id)
        ->and($childB->fresh()->parent_id)->toBe($grandparent->id);
});

test('destroy defaults to re_parent when no mode is supplied', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry))
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);

    expect($child->fresh()->parent_id)->toBeNull();
});

test('destroy re_parent keeps grandchildren attached to their moved parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);
    $grandchild = IndexEntry::factory()->for($module)->create(['parent_id' => $child->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertNoContent();

    expect($child->fresh()->parent_id)->toBeNull()
        ->and($grandchild->fresh()->parent_id)->toBe($child->id);
});

test('destroy re_parent records update changes for children and a delete for the entry', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertNoContent();

    $childChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $child->id)
        ->sole();

    expect($childChange->change_type)->toBe('update')
        ->and($childChange->classification)->toBe(DraftChangeClassification::Semantic)
        ->and($childChange->content_before['parent_id'])->toBe($entry->id)
        ->and($childChange->content_after['parent_id'])->toBeNull();

    $entryChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $entry->id)
        ->sole();

    expect($entryChange->change_type)->toBe('delete')
        ->and($entryChange->content_after)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(2);
});

test('destroy re_parent rejects a collision under the target parent without mutating content', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $targetParent = IndexEntry::factory()->for($module)->create(['term' => 'Target']);
    $entry = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent->id,
        'term' => 'Doomed',
    ]);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Duplicate',
    ]);
    $existing = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent->id,
        'term' => 'Duplicate',
    ]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    assertDatabaseHas('index_entries', ['id' => $entry->id]);
    expect($entry->fresh()->parent_id)->toBe($targetParent->id)
        ->and($child->fresh()->parent_id)->toBe($entry->id)
        ->and($existing->fresh()->parent_id)->toBe($targetParent->id)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('destroy re_parent rejects a collision at the root level without mutating content', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Doomed']);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Duplicate',
    ]);
    $existing = IndexEntry::factory()->for($module)->create(['term' => 'Duplicate']);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    assertDatabaseHas('index_entries', ['id' => $entry->id]);
    expect($child->fresh()->parent_id)->toBe($entry->id)
        ->and($existing->fresh()->parent_id)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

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

test('destroy re_parent allows a child sharing the deleted root entry term', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Shared']);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Shared',
    ]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);
    expect($child->fresh()->parent_id)->toBeNull();
});

test('destroy re_parent rejects a third entry colliding with the child term under the target parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $targetParent = IndexEntry::factory()->for($module)->create(['term' => 'Target']);
    $entry = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent->id,
        'term' => 'Doomed',
    ]);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $entry->id,
        'term' => 'Shared',
    ]);
    $existing = IndexEntry::factory()->for($module)->create([
        'parent_id' => $targetParent->id,
        'term' => 'Shared',
    ]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 're_parent'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    assertDatabaseHas('index_entries', ['id' => $entry->id]);
    expect($child->fresh()->parent_id)->toBe($entry->id)
        ->and($existing->fresh()->parent_id)->toBe($targetParent->id)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

// ── recursive mode ───────────────────────────────────────────────────────────

test('destroy recursive deletes the entire subtree', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);
    $grandchild = IndexEntry::factory()->for($module)->create(['parent_id' => $child->id]);
    $sibling = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 'recursive'])
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);
    assertDatabaseMissing('index_entries', ['id' => $child->id]);
    assertDatabaseMissing('index_entries', ['id' => $grandchild->id]);
    assertDatabaseMissing('index_entries', ['id' => $sibling->id]);
});

test('destroy recursive records a delete change for every entry in the subtree', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);
    $grandchild = IndexEntry::factory()->for($module)->create(['parent_id' => $child->id]);

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 'recursive'])
        ->assertNoContent();

    $changes = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->get();

    expect($changes)->toHaveCount(3)
        ->and($changes->pluck('change_type')->unique()->all())->toBe(['delete'])
        ->and($changes->pluck('entity_id')->all())
        ->toContain($entry->id, $child->id, $grandchild->id)
        ->and($module->refresh()->draft_revision)->toBe(3);
});

// ── validation ───────────────────────────────────────────────────────────────

test('destroy rejects an invalid mode', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    deleteJson(indexEntryDeleteUrl($system, $module, $entry), ['mode' => 'bogus'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['mode']);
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
