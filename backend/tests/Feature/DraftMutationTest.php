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
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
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

test('rule mutations reject same-module duplicate numbers with ordinary validation errors', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);
    $mutation = resolve(DraftMutation::class);

    $createErrors = null;

    try {
        $mutation->createRule($module, [
            'parent_id' => null,
            'number' => 'a.1',
            'title' => 'Duplicate Rule',
            'content' => 'Duplicate content.',
            'sort_order' => 1,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $createErrors = $validationException->errors();
    }

    expect($createErrors)->toBe(['number' => ['The number has already been taken.']]);

    $rule = Rule::factory()->for($module)->create(['number' => 'B.1']);
    $updateErrors = null;

    try {
        $mutation->updateRule($module, $rule, [
            'parent_id' => null,
            'number' => 'A.1',
            'title' => $rule->title,
            'content' => $rule->content,
            'sort_order' => $rule->sort_order,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $updateErrors = $validationException->errors();
    }

    expect($updateErrors)->toBe(['number' => ['The number has already been taken.']])
        ->and($rule->refresh()->number)->toBe('B.1')
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('a concurrent same-module rule number create collision becomes a validation error', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $mutation = resolve(DraftMutation::class);

    Rule::creating(function (Rule $rule) use ($module): void {
        DB::table('rules')->insert([
            'id' => (string) Str::ulid(),
            'module_id' => $module->id,
            'parent_id' => null,
            'number' => $rule->number,
            'title' => 'Concurrent Rule',
            'content' => 'Concurrent content.',
            'sort_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    });

    $errors = null;

    try {
        $mutation->createRule($module, [
            'parent_id' => null,
            'number' => 'R.1',
            'title' => 'Racing Rule',
            'content' => 'Racing content.',
            'sort_order' => 1,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['number' => ['The number has already been taken.']])
        ->and(Rule::query()->where('module_id', $module->id)->count())->toBe(0)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('a concurrent same-module rule number update collision becomes a validation error', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create(['number' => 'B.1']);
    $mutation = resolve(DraftMutation::class);

    Rule::updating(function (Rule $updated) use ($module): void {
        DB::table('rules')->insert([
            'id' => (string) Str::ulid(),
            'module_id' => $module->id,
            'parent_id' => null,
            'number' => $updated->number,
            'title' => 'Concurrent Rule',
            'content' => 'Concurrent content.',
            'sort_order' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    });

    $errors = null;

    try {
        $mutation->updateRule($module, $rule, [
            'parent_id' => null,
            'number' => 'A.1',
            'title' => $rule->title,
            'content' => $rule->content,
            'sort_order' => $rule->sort_order,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['number' => ['The number has already been taken.']])
        ->and($rule->fresh()?->number)->toBe('B.1')
        ->and(Rule::query()->where('module_id', $module->id)->count())->toBe(1)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('local-number rule mutations skip the system row lock while global-number mutations lock it first', function (): void {
    $user = User::factory()->superAdmin()->create();
    $localSystem = System::factory()->withoutGlobalRuleNumbers()->create();
    $localModule = Module::factory()->for($localSystem)->create();
    $globalSystem = System::factory()->withGlobalRuleNumbers()->create();
    $globalModule = Module::factory()->for($globalSystem)->create();
    $mutation = resolve(DraftMutation::class);
    $queries = [];

    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = mb_strtolower($query->sql);
    });

    $mutation->createRule($localModule, [
        'parent_id' => null,
        'number' => 'L.1',
        'title' => 'Local Rule',
        'content' => 'Local content.',
        'sort_order' => 1,
    ], $user, DraftChangeClassification::Semantic);

    $localSystemQueries = collect($queries)
        ->filter(fn (string $sql): bool => str_contains($sql, 'from "systems"') || str_contains($sql, 'from `systems`') || str_contains($sql, 'from systems'))
        ->values();

    $queries = [];

    $mutation->createRule($globalModule, [
        'parent_id' => null,
        'number' => 'G.1',
        'title' => 'Global Rule',
        'content' => 'Global content.',
        'sort_order' => 1,
    ], $user, DraftChangeClassification::Semantic);

    $globalSystemQueries = collect($queries)
        ->filter(fn (string $sql): bool => str_contains($sql, 'from "systems"') || str_contains($sql, 'from `systems`') || str_contains($sql, 'from systems'))
        ->values();

    expect($localSystemQueries)->toHaveCount(1)
        ->and($globalSystemQueries)->toHaveCount(2);
});
