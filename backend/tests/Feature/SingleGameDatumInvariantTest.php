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

test('game datum creates reject a second singleton type through the action', function (
    GameDataType $type,
    string $existingSlug,
    string $attemptSlug,
    string $name,
    array $content,
    string $message,
): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => $type, 'slug' => $existingSlug]);
    $mutation = resolve(DraftMutation::class);

    $errors = null;

    try {
        $mutation->createGameDatum($module, [
            'type' => $type->value,
            'slug' => $attemptSlug,
            'name' => $name,
            'content' => $content,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => [$message]])
        ->and(GameDatum::query()->where('module_id', $module->id)->where('type', $type)->count())->toBe(1)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([
    'sop' => [GameDataType::Sop, 'asop', 'another-sop', 'Another SOP', [], 'This module already has a sequence of play.'],
    'formation' => [GameDataType::Formation, 'formation-arracourt', 'formation-another', 'Another Roster', ['sides' => []], 'This module already has a formation roster.'],
]);

test('game datum updates reject changing a non-singleton row into an existing singleton type', function (
    GameDataType $type,
    string $existingSlug,
    string $attemptSlug,
    string $name,
    array $content,
    string $message,
): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => $type, 'slug' => $existingSlug]);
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
            'type' => $type->value,
            'slug' => $attemptSlug,
            'name' => $name,
            'content' => $content,
        ], $user, DraftChangeClassification::Semantic);
    } catch (ValidationException $validationException) {
        $errors = $validationException->errors();
    }

    expect($errors)->toBe(['type' => [$message]])
        ->and($table->refresh()->type)->toBe(GameDataType::Table)
        ->and($module->refresh()->draft_revision)->toBe(0)
        ->and(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
})->with([
    'sop' => [GameDataType::Sop, 'asop', 'another-sop', 'Another SOP', [], 'This module already has a sequence of play.'],
    'formation' => [GameDataType::Formation, 'formation-arracourt', 'formation-another', 'Another Roster', ['sides' => []], 'This module already has a formation roster.'],
]);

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
