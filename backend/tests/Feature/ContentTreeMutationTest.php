<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Enums\TreeDeletionMode;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\System;
use App\Models\User;
use App\Services\Content\ContentAdapterRegistry;
use App\Services\Content\ContentTreeMutation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;

/**
 * @return array{
 *     parent: Model,
 *     node: Model,
 *     childA: Model,
 *     childB: Model,
 *     grandchild: Model,
 * }
 */
function createTreeFixture(ContentEntityType $type, Module $module): array
{
    $modelClass = $type->modelClass();

    $parent = $modelClass::factory()->for($module)->create();
    $node = $modelClass::factory()->for($module)->create(['parent_id' => $parent->getKey()]);
    $childA = $modelClass::factory()->for($module)->create(['parent_id' => $node->getKey()]);
    $childB = $modelClass::factory()->for($module)->create(['parent_id' => $node->getKey()]);
    $grandchild = $modelClass::factory()->for($module)->create(['parent_id' => $childA->getKey()]);

    return [
        'parent' => $parent,
        'node' => $node,
        'childA' => $childA,
        'childB' => $childB,
        'grandchild' => $grandchild,
    ];
}

test('shared tree re_parent moves children, records every affected node, and deletes the node', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $tree = createTreeFixture($type, $module);

    resolve(ContentTreeMutation::class)->delete(
        $module,
        resolve(ContentAdapterRegistry::class)->tree($type),
        $tree['node'],
        TreeDeletionMode::ReParent,
        $user,
        DraftChangeClassification::Typo,
    );

    $modelClass = $type->modelClass();
    $table = (new $modelClass())->getTable();

    assertDatabaseMissing($table, ['id' => $tree['node']->getKey()]);

    expect($tree['childA']->fresh()?->parent_id)->toBe($tree['parent']->getKey())
        ->and($tree['childB']->fresh()?->parent_id)->toBe($tree['parent']->getKey())
        ->and($tree['grandchild']->fresh()?->parent_id)->toBe($tree['childA']->getKey());

    $changes = ModuleDraftChange::query()->where('module_id', $module->id)->get();

    expect($changes)->toHaveCount(3)
        ->and($changes->where('change_type', 'update'))->toHaveCount(2)
        ->and($changes->where('change_type', 'delete'))->toHaveCount(1)
        ->and($changes->pluck('classification')->unique()->all())->toBe([DraftChangeClassification::Typo])
        ->and($module->refresh()->draft_revision)->toBe(3);

    $deleteChange = $changes->firstWhere('change_type', 'delete');
    $childUpdate = $changes
        ->where('change_type', 'update')
        ->firstWhere('entity_id', $tree['childA']->getKey());

    expect($deleteChange?->entity_id)->toBe($tree['node']->getKey())
        ->and($deleteChange?->content_after)->toBeNull()
        ->and($childUpdate?->content_before['parent_id'])->toBe($tree['node']->getKey())
        ->and($childUpdate?->content_after['parent_id'])->toBe($tree['parent']->getKey());
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('shared tree recursive delete removes the subtree and records a delete for every node', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $tree = createTreeFixture($type, $module);

    resolve(ContentTreeMutation::class)->delete(
        $module,
        resolve(ContentAdapterRegistry::class)->tree($type),
        $tree['node'],
        TreeDeletionMode::Recursive,
        $user,
        DraftChangeClassification::Semantic,
    );

    $modelClass = $type->modelClass();
    $table = (new $modelClass())->getTable();

    assertDatabaseHas($table, ['id' => $tree['parent']->getKey()]);

    foreach (['node', 'childA', 'childB', 'grandchild'] as $key) {
        assertDatabaseMissing($table, ['id' => $tree[$key]->getKey()]);
    }

    $changes = ModuleDraftChange::query()->where('module_id', $module->id)->get();

    expect($changes)->toHaveCount(4)
        ->and($changes->pluck('change_type')->unique()->all())->toBe(['delete'])
        ->and($module->refresh()->draft_revision)->toBe(4);
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('shared tree re_parent rejects an Index entry collision without mutating content', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Target']);
    $node = IndexEntry::factory()->for($module)->create([
        'parent_id' => $parent->id,
        'term' => 'Doomed',
    ]);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $node->id,
        'term' => 'Duplicate',
    ]);
    IndexEntry::factory()->for($module)->create([
        'parent_id' => $parent->id,
        'term' => 'Duplicate',
    ]);

    expect(fn () => resolve(ContentTreeMutation::class)->delete(
        $module,
        resolve(ContentAdapterRegistry::class)->tree(ContentEntityType::IndexEntry),
        $node,
        TreeDeletionMode::ReParent,
        $user,
        DraftChangeClassification::Semantic,
    ))->toThrow(ValidationException::class, 'Cannot re-parent');

    expect(IndexEntry::query()->find($node->id))->not->toBeNull()
        ->and($child->fresh()?->parent_id)->toBe($node->id)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->count())->toBe(0);
});
