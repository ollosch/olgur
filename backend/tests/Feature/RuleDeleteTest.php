<?php

declare(strict_types=1);

use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;

function ruleDeleteUrl(System $system, Module $module, Rule $rule): string
{
    return '/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id;
}

test('destroy with no children deletes the rule and records a delete change', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    deleteJson(ruleDeleteUrl($system, $module, $rule))
        ->assertNoContent();

    assertDatabaseMissing('rules', ['id' => $rule->id]);

    $change = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'rule')
        ->where('entity_id', $rule->id)
        ->sole();

    expect($change->change_type)->toBe('delete')
        ->and($change->classification)->toBe(DraftChangeClassification::Semantic)
        ->and($change->content_before['number'])->toBe($rule->number)
        ->and($change->content_after)->toBeNull();
});

test('destroy defaults to re_parent when no mode is supplied', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $child = Rule::factory()->for($module)->create(['parent_id' => $rule->id]);

    actingAs($user);

    deleteJson(ruleDeleteUrl($system, $module, $rule))
        ->assertNoContent();

    assertDatabaseMissing('rules', ['id' => $rule->id]);

    expect($child->fresh()->parent_id)->toBeNull();
});

test('destroy rejects an invalid mode', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    deleteJson(ruleDeleteUrl($system, $module, $rule), ['mode' => 'bogus'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['mode']);
});
