<?php

declare(strict_types=1);

use App\Actions\DraftMutation;
use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use Illuminate\Validation\ValidationException;

use function Pest\Laravel\assertDatabaseMissing;

test('game datum create update and delete record snapshots and revision through the action', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $mutation = resolve(DraftMutation::class);

    $created = $mutation->createGameDatum($module, [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ], $user, DraftChangeClassification::Semantic);

    $createChange = ModuleDraftChange::query()->where('entity_id', $created->id)->sole();

    expect($createChange->entity_type)->toBe(ContentEntityType::GameDatum)
        ->and($createChange->change_type)->toBe('create')
        ->and($createChange->content_before)->toBeNull()
        ->and($createChange->content_after['slug'])->toBe('ift')
        ->and($module->refresh()->draft_revision)->toBe(1);

    $updated = $mutation->updateGameDatum($module, $created, [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Updated Table',
        'content' => ['rows' => ['new']],
    ], $user, DraftChangeClassification::Typo);

    $updateChange = ModuleDraftChange::query()
        ->where('entity_id', $created->id)
        ->where('change_type', 'update')
        ->sole();

    expect($updated->name)->toBe('Updated Table')
        ->and($updateChange->classification)->toBe(DraftChangeClassification::Typo)
        ->and($updateChange->content_before['name'])->toBe('Infantry Fire Table')
        ->and($updateChange->content_after['name'])->toBe('Updated Table')
        ->and($module->refresh()->draft_revision)->toBe(2);

    $mutation->deleteGameDatum($module, $updated, $user, DraftChangeClassification::Semantic);

    assertDatabaseMissing('game_data', ['id' => $created->id]);

    $deleteChange = ModuleDraftChange::query()
        ->where('entity_id', $created->id)
        ->where('change_type', 'delete')
        ->sole();

    expect($deleteChange->content_before['slug'])->toBe('ift')
        ->and($deleteChange->content_after)->toBeNull()
        ->and($module->refresh()->draft_revision)->toBe(3);
});

test('rule mutations reject cross-module duplicate numbers for global-number systems', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $ruleA = Rule::factory()->for($moduleA)->create(['number' => 'A.1']);
    $ruleB = Rule::factory()->for($moduleB)->create(['number' => 'B.1']);
    $mutation = resolve(DraftMutation::class);

    expect(fn () => $mutation->createRule($moduleB, [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Duplicate Rule',
        'content' => 'Duplicate content.',
        'sort_order' => 1,
    ], $user, DraftChangeClassification::Semantic))->toThrow(ValidationException::class);

    expect(fn () => $mutation->updateRule($moduleB, $ruleB, [
        'parent_id' => $ruleB->parent_id,
        'number' => $ruleA->number,
        'title' => $ruleB->title,
        'content' => $ruleB->content,
        'sort_order' => $ruleB->sort_order,
    ], $user, DraftChangeClassification::Semantic))->toThrow(ValidationException::class);

    expect($moduleB->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $moduleB->id)->count())->toBe(0);
});

test('rule mutations allow cross-module duplicate numbers for local-number systems', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Rule::factory()->for($moduleA)->create(['number' => 'A.1']);
    $mutation = resolve(DraftMutation::class);

    $rule = $mutation->createRule($moduleB, [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Local Number Rule',
        'content' => 'Local content.',
        'sort_order' => 1,
    ], $user, DraftChangeClassification::Semantic);

    expect($rule->number)->toBe('A.1')
        ->and($moduleB->refresh()->draft_revision)->toBe(1)
        ->and(ModuleDraftChange::query()->where('module_id', $moduleB->id)->sole()->content_after['number'])->toBe('A.1');
});
