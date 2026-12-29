<?php

declare(strict_types=1);

use App\Actions\DraftMutation;
use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use App\Services\TreeGuard;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * @return array<string, mixed>
 */
function treeGuardAttributes(ContentEntityType $type, ?string $parentId, string $suffix = '1'): array
{
    if ($type === ContentEntityType::Rule) {
        return [
            'parent_id' => $parentId,
            'number' => 'GUARD.'.$suffix,
            'title' => 'Guard Rule '.$suffix,
            'content' => 'Guard rule content.',
            'sort_order' => 1,
        ];
    }

    return [
        'parent_id' => $parentId,
        'term' => 'Guard Term '.$suffix,
        'definition' => 'Guard definition.',
        'notes' => 'Guard notes.',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];
}

/**
 * @param  array<string, mixed>  $attributes
 */
function createDraftEntity(
    DraftMutation $mutation,
    ContentEntityType $type,
    Module $module,
    array $attributes,
    User $user,
): void {
    if ($type === ContentEntityType::Rule) {
        $mutation->createRule($module, $attributes, $user, DraftChangeClassification::Semantic);

        return;
    }

    $mutation->createIndexEntry($module, $attributes, $user, DraftChangeClassification::Semantic);
}

/**
 * @param  array<string, mixed>  $attributes
 */
function updateDraftEntity(
    DraftMutation $mutation,
    ContentEntityType $type,
    Module $module,
    Model $record,
    array $attributes,
    User $user,
): void {
    if ($type === ContentEntityType::Rule) {
        assert($record instanceof Rule);
        $mutation->updateRule($module, $record, $attributes, $user, DraftChangeClassification::Semantic);

        return;
    }

    assert($record instanceof IndexEntry);
    $mutation->updateIndexEntry($module, $record, $attributes, $user, DraftChangeClassification::Semantic);
}

test('tree guard validates parents by content entity type', function (ContentEntityType $type): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();

    $parent = $modelClass::factory()->for($module)->create();
    $child = $modelClass::factory()->for($module)->create(['parent_id' => $parent->getKey()]);
    $grandchild = $modelClass::factory()->for($module)->create(['parent_id' => $child->getKey()]);
    $foreign = $modelClass::factory()->for($other)->create();
    $guard = resolve(TreeGuard::class);

    expect($guard->allowsParent($type, $module, (string) $parent->getKey(), (string) $child->getKey()))->toBeTrue()
        ->and($guard->allowsParent($type, $module, (string) $parent->getKey()))->toBeTrue()
        ->and($guard->allowsParent($type, $module, (string) $foreign->getKey(), (string) $child->getKey()))->toBeFalse()
        ->and($guard->allowsParent($type, $module, '01MISSINGPARENT0000000000', (string) $child->getKey()))->toBeFalse()
        ->and($guard->allowsParent($type, $module, (string) $child->getKey(), (string) $child->getKey()))->toBeFalse()
        ->and($guard->allowsParent($type, $module, (string) $grandchild->getKey(), (string) $child->getKey()))->toBeFalse();
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('tree guard validation rule rejects invalid parents with the normal message', function (ContentEntityType $type): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();
    $parent = $modelClass::factory()->for($module)->create();
    $child = $modelClass::factory()->for($module)->create(['parent_id' => $parent->getKey()]);
    $grandchild = $modelClass::factory()->for($module)->create(['parent_id' => $child->getKey()]);
    $guard = resolve(TreeGuard::class);

    $valid = Validator::make(
        ['parent_id' => $parent->getKey()],
        ['parent_id' => [$guard->parentRule($type, $module, $child->getKey())]],
    );
    $invalid = Validator::make(
        ['parent_id' => $grandchild->getKey()],
        ['parent_id' => [$guard->parentRule($type, $module, $child->getKey())]],
    );

    expect($valid->passes())->toBeTrue()
        ->and($invalid->fails())->toBeTrue()
        ->and($invalid->errors()->first('parent_id'))->toBe('The selected parent is not valid for this tree.');
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('direct draft mutation create rejects an invalid parent without form request validation', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();
    $foreignParent = $modelClass::factory()->for($other)->create();
    $mutation = resolve(DraftMutation::class);
    $errors = null;

    try {
        createDraftEntity($mutation, $type, $module, treeGuardAttributes($type, (string) $foreignParent->getKey()), $user);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['parent_id' => [TreeGuard::INVALID_PARENT_MESSAGE]])
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('direct draft mutation update rejects self descendant and cross-module parents', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();
    $record = $modelClass::factory()->for($module)->create();
    $child = $modelClass::factory()->for($module)->create(['parent_id' => $record->getKey()]);
    $grandchild = $modelClass::factory()->for($module)->create(['parent_id' => $child->getKey()]);
    $foreignParent = $modelClass::factory()->for($other)->create();
    $mutation = resolve(DraftMutation::class);

    foreach ([
        (string) $record->getKey(),
        (string) $grandchild->getKey(),
        (string) $foreignParent->getKey(),
    ] as $parentId) {
        expect(fn () => updateDraftEntity($mutation, $type, $module, $record, treeGuardAttributes($type, $parentId), $user))
            ->toThrow(ValidationException::class, TreeGuard::INVALID_PARENT_MESSAGE);
    }

    expect($record->fresh()?->parent_id)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('direct draft mutation update with omitted parent_id checks and preserves the stored parent and create defaults null', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();
    $parent = $modelClass::factory()->for($module)->create();
    $child = $modelClass::factory()->for($module)->create(['parent_id' => $parent->getKey()]);
    $foreignParent = $modelClass::factory()->for($other)->create();
    $invalid = $modelClass::factory()->for($module)->create(['parent_id' => $foreignParent->getKey()]);
    $mutation = resolve(DraftMutation::class);

    $omitted = treeGuardAttributes($type, null, 'omitted');
    unset($omitted['parent_id']);

    updateDraftEntity($mutation, $type, $module, $child, $omitted, $user);

    expect($child->fresh()?->parent_id)->toBe($parent->getKey());

    $invalidAttributes = treeGuardAttributes($type, null, 'invalid');
    unset($invalidAttributes['parent_id']);

    expect(fn () => updateDraftEntity($mutation, $type, $module, $invalid, $invalidAttributes, $user))
        ->toThrow(ValidationException::class, TreeGuard::INVALID_PARENT_MESSAGE);

    expect($invalid->fresh()?->parent_id)->toBe($foreignParent->getKey());

    $createAttributes = treeGuardAttributes($type, null, 'created');
    unset($createAttributes['parent_id']);

    $created = $type === ContentEntityType::Rule
        ? $mutation->createRule($module, $createAttributes, $user, DraftChangeClassification::Semantic)
        : $mutation->createIndexEntry($module, $createAttributes, $user, DraftChangeClassification::Semantic);

    expect($created->parent_id)->toBeNull();
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);

test('stale pre-validation cannot commit a parent that became a descendant under the lock', function (ContentEntityType $type): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $modelClass = $type->modelClass();
    $record = $modelClass::factory()->for($module)->create();
    $candidate = $modelClass::factory()->for($module)->create();
    $guard = resolve(TreeGuard::class);
    $mutation = resolve(DraftMutation::class);

    expect($guard->allowsParent($type, $module, (string) $candidate->getKey(), (string) $record->getKey()))->toBeTrue();

    $candidate->update(['parent_id' => $record->getKey()]);

    expect(fn () => updateDraftEntity($mutation, $type, $module, $record, treeGuardAttributes($type, (string) $candidate->getKey()), $user))
        ->toThrow(ValidationException::class, TreeGuard::INVALID_PARENT_MESSAGE);

    expect($record->fresh()?->parent_id)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([ContentEntityType::Rule, ContentEntityType::IndexEntry]);
