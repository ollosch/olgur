<?php

declare(strict_types=1);

use App\Actions\DraftMutation;
use App\Enums\DraftChangeClassification;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\System;
use App\Models\User;
use Illuminate\Validation\ValidationException;

test('game datum creates reject a second sop through the action', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);
    $mutation = resolve(DraftMutation::class);

    $errors = null;

    try {
        $mutation->createGameDatum($module, [
            'type' => GameDataType::Sop->value,
            'slug' => 'another-sop',
            'name' => 'Another SOP',
            'content' => [],
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => ['This module already has a sequence of play.']])
        ->and(GameDatum::query()->where('module_id', $module->id)->where('type', GameDataType::Sop)->count())->toBe(1)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('game datum creates reject a second formation through the action', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Formation, 'slug' => 'formation-arracourt']);
    $mutation = resolve(DraftMutation::class);

    $errors = null;

    try {
        $mutation->createGameDatum($module, [
            'type' => GameDataType::Formation->value,
            'slug' => 'formation-another',
            'name' => 'Another Roster',
            'content' => ['sides' => []],
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => ['This module already has a formation roster.']])
        ->and(GameDatum::query()->where('module_id', $module->id)->where('type', GameDataType::Formation)->count())->toBe(1)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('game datum updates reject changing a non-singleton row into an existing sop', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);
    $mutation = resolve(DraftMutation::class);

    $errors = null;

    try {
        $mutation->updateGameDatum($module, $table, [
            'type' => GameDataType::Sop->value,
            'slug' => 'another-sop',
            'name' => 'Another SOP',
            'content' => [],
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => ['This module already has a sequence of play.']])
        ->and($table->refresh()->type)->toBe(GameDataType::Table)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('game datum updates reject changing a non-singleton row into an existing formation', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Formation, 'slug' => 'formation-arracourt']);
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);
    $mutation = resolve(DraftMutation::class);

    $errors = null;

    try {
        $mutation->updateGameDatum($module, $table, [
            'type' => GameDataType::Formation->value,
            'slug' => 'formation-another',
            'name' => 'Another Roster',
            'content' => ['sides' => []],
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => ['This module already has a formation roster.']])
        ->and($table->refresh()->type)->toBe(GameDataType::Table)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('game datum updates allow keeping the existing sop and formation rows', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $sop = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => []],
    ]);
    $formation = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation-arracourt',
        'name' => 'Arracourt',
        'content' => ['sides' => []],
    ]);
    $mutation = resolve(DraftMutation::class);

    $updatedSop = $mutation->updateGameDatum($module, $sop, [
        'type' => GameDataType::Sop->value,
        'slug' => 'asop',
        'name' => 'Renamed SOP',
        'content' => ['phases' => []],
    ], $user, DraftChangeClassification::Semantic);
    $updatedFormation = $mutation->updateGameDatum($module, $formation, [
        'type' => GameDataType::Formation->value,
        'slug' => 'formation-arracourt',
        'name' => 'Renamed Roster',
        'content' => ['sides' => []],
    ], $user, DraftChangeClassification::Semantic);

    expect($updatedSop->name)->toBe('Renamed SOP')
        ->and($updatedFormation->name)->toBe('Renamed Roster')
        ->and($module->refresh()->draft_revision)->toBe(2);
});

test('game datum mutations allow the same singleton type in another module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);
    $mutation = resolve(DraftMutation::class);

    $sop = $mutation->createGameDatum($other, [
        'type' => GameDataType::Sop->value,
        'slug' => 'asop',
        'name' => 'Other SOP',
        'content' => ['phases' => []],
    ], $user, DraftChangeClassification::Semantic);

    expect($sop->module_id)->toBe($other->id)
        ->and($other->refresh()->draft_revision)->toBe(1);
});
