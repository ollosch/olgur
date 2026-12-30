<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

test('children are ordered by sort_order', function (): void {
    $parent = Rule::factory()->create();
    $third = Rule::factory()->create(['parent_id' => $parent->id, 'sort_order' => 30]);
    $first = Rule::factory()->create(['parent_id' => $parent->id, 'sort_order' => 10]);
    $second = Rule::factory()->create(['parent_id' => $parent->id, 'sort_order' => 20]);

    $children = $parent->children;

    expect($children->pluck('id')->all())->toBe([$first->id, $second->id, $third->id]);
});

test('rule number is unique per module', function (): void {
    $module = Module::factory()->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);

    expect(fn () => Rule::factory()->for($module)->create(['number' => 'A.1']))
        ->toThrow(QueryException::class);
});

test('same rule number is allowed across different modules', function (): void {
    $moduleA = Module::factory()->create();
    $moduleB = Module::factory()->create();
    $ruleA = Rule::factory()->for($moduleA)->create(['number' => 'A.1']);
    $ruleB = Rule::factory()->for($moduleB)->create(['number' => 'A.1']);

    expect($ruleA->exists)->toBeTrue()
        ->and($ruleB->exists)->toBeTrue();
});

test('deleting a module cascades to its rules', function (): void {
    $module = Module::factory()->create();
    $rule = Rule::factory()->for($module)->create();

    $module->delete();

    expect(Rule::query()->find($rule->id))->toBeNull();
});

test('rule create and update require the parent_id key instead of merging stored state', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'number' => 'A.1',
        'title' => 'Test Rule',
        'content' => 'Rule content.',
        'sort_order' => 1,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);
});
