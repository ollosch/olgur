<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();
    $url = str_replace(['{system}', '{module}', '{game_datum}'], [$system->id, $module->id, $gameDatum->id], $path);

    $this->$method($url)->assertUnauthorized();
})->with([
    'index' => ['getJson',    '/api/systems/{system}/modules/{module}/game-data'],
    'store' => ['postJson',   '/api/systems/{system}/modules/{module}/game-data'],
    'show' => ['getJson',    '/api/systems/{system}/modules/{module}/game-data/{game_datum}'],
    'update' => ['patchJson',  '/api/systems/{system}/modules/{module}/game-data/{game_datum}'],
    'destroy' => ['deleteJson', '/api/systems/{system}/modules/{module}/game-data/{game_datum}'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns game data for the module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->count(3)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('index does not return game data from other modules', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    GameDatum::factory()->for($other)->count(2)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')
        ->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

test('index orders game data by type then slug then id', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Vehicle, 'slug' => 'alpha']);
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Table, 'slug' => 'zulu']);
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Table, 'slug' => 'alpha']);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')
        ->assertSuccessful();

    $ordered = collect($response->json('data'))
        ->map(fn (array $datum): string => $datum['type'].':'.$datum['slug'])
        ->all();
    expect($ordered)->toBe(['table:alpha', 'table:zulu', 'vehicle:alpha']);
});

// ── store ────────────────────────────────────────────────────────────────────

test('store creates a game datum within a module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'Advanced Sequence of Play',
        'content' => ['phases' => []],
    ])->assertCreated();

    $response->assertJsonPath('data.type', 'sop');
    $response->assertJsonPath('data.slug', 'asop');
    $response->assertJsonPath('data.name', 'Advanced Sequence of Play');
    $response->assertJsonPath('data.module_id', $module->id);

    assertDatabaseHas('game_data', ['slug' => 'asop', 'module_id' => $module->id, 'type' => 'sop', 'name' => 'Advanced Sequence of Play']);
});

test('store accepts formation game data type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'formation',
        'slug' => 'formation-arracourt',
        'name' => 'Arracourt',
        'content' => ['id' => 'arracourt', 'name' => 'Arracourt', 'sides' => []],
    ])
        ->assertCreated()
        ->assertJsonPath('data.type', 'formation')
        ->assertJsonPath('data.slug', 'formation-arracourt');

    assertDatabaseHas('game_data', [
        'module_id' => $module->id,
        'type' => 'formation',
        'slug' => 'formation-arracourt',
    ]);
});

test('store and update reject the same invalid game data fields', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'type' => 'bogus',
        'slug' => 123,
        'name' => str_repeat('a', 256),
        'content' => 'not-an-array',
        'classification' => 'bogus',
    ];

    $storeErrors = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', $invalid)
        ->assertUnprocessable()
        ->json('errors');

    $updateErrors = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, $invalid)
        ->assertUnprocessable()
        ->json('errors');

    expect(array_keys($storeErrors))->toEqualCanonicalizing(array_keys($updateErrors))
        ->and(array_keys($storeErrors))->toContain('type', 'slug', 'name', 'content', 'classification');
});

test('store and update persist only validated game data payloads and classification', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $payload = [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ];

    $storeResponse = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        ...$payload,
        'classification' => 'typo',
        'id' => 'forged-id',
        'extra' => 'ignored',
    ])
        ->assertCreated()
        ->assertJsonPath('data.module_id', $module->id);

    $gameDatumId = $storeResponse->json('data.id');

    expect($gameDatumId)->not->toBe('forged-id');

    $createChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'game_datum')
        ->where('entity_id', $gameDatumId)
        ->where('change_type', 'create')
        ->sole();

    expect($createChange->classification)->toBe(DraftChangeClassification::Typo);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatumId, [
        ...$payload,
        'name' => 'Updated Table',
        'classification' => 'typo',
        'id' => 'forged-update-id',
        'extra' => 'ignored',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.id', $gameDatumId)
        ->assertJsonPath('data.name', 'Updated Table');

    $updateChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'game_datum')
        ->where('entity_id', $gameDatumId)
        ->where('change_type', 'update')
        ->sole();

    expect($updateChange->classification)->toBe(DraftChangeClassification::Typo)
        ->and($updateChange->content_after['name'])->toBe('Updated Table');
});

test('store requires type, slug, and data', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type', 'slug', 'name', 'content']);
});

test('store and update reject oversize game data columns with 422', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'type' => 'table',
        'slug' => str_repeat('a', 256),
        'name' => str_repeat('a', 256),
        'content' => ['rows' => []],
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['slug', 'name']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['slug', 'name']);

    assertDatabaseHas('game_data', [
        'id' => $gameDatum->id,
        'slug' => $gameDatum->slug,
        'name' => $gameDatum->name,
    ]);
});

test('store rejects invalid type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'invalid',
        'slug' => 'test',
        'name' => 'Test',
        'content' => [],
    ])->assertUnprocessable()->assertJsonValidationErrors(['type']);
});

test('store rejects duplicate slug for same type within module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => [],
    ])->assertUnprocessable()->assertJsonValidationErrors(['slug']);
});

test('store allows same slug for different types within module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'main']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'vehicle',
        'slug' => 'main',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ])->assertCreated();
});

test('store rejects a second sop for a module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'sop',
        'slug' => 'another-sop',
        'name' => 'Another SOP',
        'content' => [],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type'])
        ->assertJsonPath('errors.type.0', 'This module already has a sequence of play.');
});

test('store rejects a second formation roster for a module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation-arracourt',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'formation',
        'slug' => 'formation-another',
        'name' => 'Another Roster',
        'content' => ['id' => 'another', 'name' => 'Another Roster', 'sides' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type'])
        ->assertJsonPath('errors.type.0', 'This module already has a formation roster.');
});

test('store allows a formation roster on another module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation-arracourt',
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$other->id.'/game-data', [
        'type' => 'formation',
        'slug' => 'formation-arracourt',
        'name' => 'Other Roster',
        'content' => ['id' => 'other', 'name' => 'Other Roster', 'sides' => []],
    ])->assertCreated()->assertJsonPath('data.type', 'formation');
});

test('typed game data endpoints record create update and delete draft changes', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $payload = [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ];

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', $payload)
        ->assertCreated();

    $gameDatumId = $response->json('data.id');

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatumId, [
        ...$payload,
        'name' => 'Updated Table',
    ])->assertSuccessful();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatumId)
        ->assertNoContent();

    $changes = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->get();

    expect($changes->pluck('change_type')->all())->toEqualCanonicalizing(['create', 'update', 'delete'])
        ->and($changes->pluck('entity_type')->unique()->all())->toBe([ContentEntityType::GameDatum])
        ->and($module->refresh()->draft_revision)->toBe(3);
});

// ── show ─────────────────────────────────────────────────────────────────────

test('show returns a single game datum', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertSuccessful();

    $response->assertJsonPath('data.id', $gameDatum->id);
});

test('show returns 404 for game datum belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($other)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertNotFound();
});

// ── update ───────────────────────────────────────────────────────────────────

test('update modifies a game datum', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => ['setup']],
    ]);

    actingAs($user);

    $response = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'Updated ASOP',
        'content' => ['phases' => ['rally']],
    ])->assertSuccessful();

    $response->assertJsonPath('data.content.phases.0', 'rally')
        ->assertJsonPath('data.name', 'Updated ASOP');
    assertDatabaseHas('game_data', ['id' => $gameDatum->id, 'name' => 'Updated ASOP']);
});

test('update requires every game data field', function (string $field): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    $payload = [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ];
    unset($payload[$field]);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with(['type', 'slug', 'name', 'content']);

test('update rejects a partial payload instead of merging stored fields', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => ['old']],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'content' => ['rows' => ['new']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type', 'slug', 'name']);

    assertDatabaseHas('game_data', [
        'id' => $gameDatum->id,
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
    ]);
    expect($gameDatum->fresh()->content)->toBe(['rows' => ['old']]);
});

test('update returns 404 for game datum belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($other)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => $gameDatum->type->value,
        'slug' => $gameDatum->slug,
        'name' => $gameDatum->name,
        'content' => $gameDatum->content,
    ])
        ->assertNotFound();
});

test('update allows keeping the module sop type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'Renamed SOP',
        'content' => ['phases' => []],
    ])->assertSuccessful()->assertJsonPath('data.name', 'Renamed SOP');
});

test('update allows keeping the module formation type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation-arracourt',
        'name' => 'Arracourt',
        'content' => ['id' => 'arracourt', 'name' => 'Arracourt', 'sides' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'formation',
        'slug' => 'formation-arracourt',
        'name' => 'Renamed Roster',
        'content' => ['id' => 'arracourt', 'name' => 'Renamed Roster', 'sides' => []],
    ])->assertSuccessful()->assertJsonPath('data.name', 'Renamed Roster');
});

test('update rejects changing a non-formation datum into a second formation', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation-arracourt',
    ]);
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$table->id, [
        'type' => 'formation',
        'slug' => 'formation-other',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type'])
        ->assertJsonPath('errors.type.0', 'This module already has a formation roster.');
});

test('update rejects a payload without type instead of merging the stored type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'taken',
        'name' => 'Taken Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$table->id, [
        'slug' => 'taken',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ])->assertUnprocessable()->assertJsonValidationErrors(['type']);

    assertDatabaseHas('game_data', ['id' => $table->id, 'type' => 'table', 'slug' => 'ift']);
});

test('update rejects duplicate slug for the submitted type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Vehicle,
        'slug' => 'pzib',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ]);
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Vehicle,
        'slug' => 'taken',
        'name' => 'Taken Vehicle',
        'content' => ['name' => 'Taken Vehicle'],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$datum->id, [
        'type' => 'vehicle',
        'slug' => 'taken',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ])->assertUnprocessable()->assertJsonValidationErrors(['slug']);
});

test('update allows keeping its own slug', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$datum->id, [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ])->assertSuccessful()->assertJsonPath('data.slug', 'ift');
});

test('update allows changing a non-sop datum into the module sop when none exists', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$table->id, [
        'type' => 'sop',
        'slug' => 'asop',
        'name' => 'Sequence of Play',
        'content' => ['phases' => []],
    ])->assertSuccessful()->assertJsonPath('data.type', 'sop');

    expect($module->sop()?->is($table))->toBeTrue();
});

test('update rejects changing a non-sop datum into a second sop', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop',
        'name' => 'ASOP',
        'content' => ['phases' => []],
    ]);
    $table = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$table->id, [
        'type' => 'sop',
        'slug' => 'another-sop',
        'name' => 'Another SOP',
        'content' => ['phases' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['type'])
        ->assertJsonPath('errors.type.0', 'This module already has a sequence of play.');
});

test('update allows changing a datum to a non-sop type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Table,
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => ['rows' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'vehicle',
        'slug' => 'pzib',
        'name' => 'PzKpfw IB',
        'content' => ['name' => 'PzKpfw IB'],
    ])->assertSuccessful();
});

// ── destroy ──────────────────────────────────────────────────────────────────

test('destroy deletes a game datum', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertNoContent();

    assertDatabaseMissing('game_data', ['id' => $gameDatum->id]);
});

test('destroy returns 404 for game datum belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($other)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertNotFound();
});

// ── authorization ────────────────────────────────────────────────────────────

test('regular user cannot list game data', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')
        ->assertForbidden();
});

test('regular user cannot create a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', ['type' => 'sop', 'slug' => 'asop', 'name' => 'ASOP', 'content' => ['phases' => []]])
        ->assertForbidden();
});

test('regular user cannot update a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'table',
        'slug' => 'ift',
        'name' => 'Infantry Fire Table',
        'content' => [],
    ])
        ->assertForbidden();
});

test('regular user cannot delete a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertForbidden();
});

test('module subscriber cannot list draft game data', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')
        ->assertForbidden();
});

test('module subscriber cannot create a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', ['type' => 'sop', 'slug' => 'asop', 'name' => 'ASOP', 'content' => ['phases' => []]])
        ->assertForbidden();
});

test('module editor can create a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', ['type' => 'vehicle', 'slug' => 'pzib', 'name' => 'PzKpfw IB', 'content' => ['name' => 'PzKpfw IB']])
        ->assertCreated();
});

test('module editor cannot create a game datum in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/game-data', ['type' => 'vehicle', 'slug' => 'pzib', 'name' => 'PzKpfw IB', 'content' => ['name' => 'PzKpfw IB']])
        ->assertForbidden();
});

test('module editor cannot update a game datum in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/game-data/'.$gameDatum->id, [
        'type' => $gameDatum->type->value,
        'slug' => $gameDatum->slug,
        'name' => $gameDatum->name,
        'content' => ['updated' => true],
    ])
        ->assertForbidden();
});

test('module editor cannot delete a game datum in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/game-data/'.$gameDatum->id)
        ->assertForbidden();
});

test('system admin can create a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', ['type' => 'table', 'slug' => 'ift', 'name' => 'Infantry Fire Table', 'content' => ['rows' => []]])
        ->assertCreated();
});

test('module subscriber cannot view a draft game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertForbidden();
});

test('system admin can view a single game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertSuccessful()
        ->assertJsonPath('data.id', $gameDatum->id);
});

test('module editor can update a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Sop,
        'slug' => 'asop-editor',
        'name' => 'ASOP Editor',
        'content' => ['phases' => []],
    ]);
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'sop',
        'slug' => 'asop-editor',
        'name' => 'ASOP Editor',
        'content' => ['updated' => true],
    ])
        ->assertSuccessful();
});

test('module editor can delete a game datum', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id)
        ->assertNoContent();

    assertDatabaseMissing('game_data', ['id' => $gameDatum->id]);
});
