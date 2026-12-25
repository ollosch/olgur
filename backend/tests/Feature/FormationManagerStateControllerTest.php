<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\ToolState;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\getJson;
use function Pest\Laravel\putJson;

function formationManagerStateUrlFor(System $system, Module $module): string
{
    return sprintf('/api/systems/%s/modules/%s/formation-manager-state', $system->id, $module->id);
}

function formationManagerSubscriberFor(System $system, Module $module): User
{
    ModuleVersion::factory()->for($module)->released()->create();

    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    return $user;
}

function formationManagerDocument(): array
{
    return [
        'version' => 1,
        'sides' => [
            [
                'id' => 'allies',
                'unassignedArtilleryPoints' => 1,
                'formations' => [
                    [
                        'formationId' => 'cca-4-arm-bde',
                        'fatigue' => 0,
                        'preparedDefense' => false,
                        'msrBlockedLevel' => 0,
                        'done' => false,
                        'artilleryPoints' => 2,
                        'supportUnitIds' => [],
                        'units' => [
                            ['unitId' => '10-arm-inf-bn', 'status' => 'in_play', 'steps' => 4],
                        ],
                    ],
                ],
                'independents' => [],
            ],
        ],
    ];
}

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $url = formationManagerStateUrlFor($system, $module);

    $this->$method($url, ['content' => ['version' => 1, 'sides' => []]])->assertUnauthorized();
})->with([
    'get' => ['getJson'],
    'put' => ['putJson'],
]);

// ── Controller behaviour ─────────────────────────────────────────────────────

test('get returns null data when the current user has no saved state', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertExactJson(['data' => null]);
});

test('put creates the formation manager state and get returns it', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);
    $content = formationManagerDocument();

    actingAs($user);

    $response = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => $content,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.name', 'Formation Manager')
        ->assertJsonPath('data.content', $content);

    $id = $response->json('data.id');
    expect($id)->toBeString()->not->toBeEmpty()
        ->and($response->json('data.created_at'))->not->toBeNull()
        ->and($response->json('data.updated_at'))->not->toBeNull();

    assertDatabaseHas('tool_states', [
        'id' => $id,
        'user_id' => $user->id,
        'module_id' => $module->id,
        'tool' => 'formation-manager',
        'name' => 'Formation Manager',
    ]);

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.name', 'Formation Manager')
        ->assertJsonPath('data.content', $content);
});

test('put stores a supplied name', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    putJson(formationManagerStateUrlFor($system, $module), [
        'name' => 'Arracourt',
        'content' => formationManagerDocument(),
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.name', 'Arracourt');

    assertDatabaseHas('tool_states', [
        'user_id' => $user->id,
        'module_id' => $module->id,
        'tool' => 'formation-manager',
        'name' => 'Arracourt',
    ]);
});

test('second put overwrites content and preserves the state id and name', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);
    $first = formationManagerDocument();

    actingAs($user);

    $created = putJson(formationManagerStateUrlFor($system, $module), [
        'name' => 'Arracourt',
        'content' => $first,
    ])->assertSuccessful();

    $id = $created->json('data.id');
    $updated = ['version' => 1, 'sides' => []];
    $second = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => $updated,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.name', 'Arracourt')
        ->assertJsonPath('data.content', $updated);

    expect($second->json('data.id'))->toBe($id);
    expect(ToolState::query()->where('user_id', $user->id)->where('module_id', $module->id)->count())
        ->toBe(1);
});

test('put updates the name when supplied on a later save', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    $created = putJson(formationManagerStateUrlFor($system, $module), [
        'name' => 'Old Label',
        'content' => formationManagerDocument(),
    ])->assertSuccessful();

    putJson(formationManagerStateUrlFor($system, $module), [
        'name' => 'New Label',
        'content' => ['version' => 1, 'sides' => []],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.id', $created->json('data.id'))
        ->assertJsonPath('data.name', 'New Label');
});

test('another user cannot read or overwrite the first user state', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $owner = formationManagerSubscriberFor($system, $module);
    $other = formationManagerSubscriberFor($system, $module);
    $ownerContent = formationManagerDocument();

    actingAs($owner);
    $ownerState = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => $ownerContent,
    ])->assertSuccessful();

    actingAs($other);
    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertExactJson(['data' => null]);

    $otherContent = ['version' => 1, 'sides' => []];
    $otherState = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => $otherContent,
    ])->assertSuccessful();

    expect($otherState->json('data.id'))->not->toBe($ownerState->json('data.id'));

    actingAs($owner);
    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertJsonPath('data.id', $ownerState->json('data.id'))
        ->assertJsonPath('data.content', $ownerContent);
});

test('rows for another tool id do not leak into formation manager state', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);
    $other = ToolState::factory()->for($user)->for($module)->create([
        'tool' => 'another-tool',
        'name' => 'Other Tool',
        'content' => ['other' => true],
    ]);

    actingAs($user);

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertExactJson(['data' => null]);

    $created = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertSuccessful();

    expect($created->json('data.id'))->not->toBe($other->id);
    expect(ToolState::query()->where('user_id', $user->id)->count())->toBe(2);

    $other->refresh();
    expect($other->tool)->toBe('another-tool')
        ->and($other->name)->toBe('Other Tool')
        ->and($other->content)->toBe(['other' => true]);
});

test('put rejects missing or malformed content', function (array $payload): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    putJson(formationManagerStateUrlFor($system, $module), $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);
})->with([
    'missing content' => [[]],
    'string content' => [['content' => 'not-an-object']],
    'list content' => [['content' => ['a', 'b']]],
    'empty list content' => [['content' => []]],
    'numeric content' => [['content' => 42]],
]);

test('put accepts an empty JSON object content', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    putJson(formationManagerStateUrlFor($system, $module), [
        'content' => (object) [],
    ])->assertSuccessful();

    assertDatabaseHas('tool_states', [
        'user_id' => $user->id,
        'module_id' => $module->id,
        'tool' => 'formation-manager',
    ]);
});

test('put rejects invalid names', function (array $payload): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);

    putJson(formationManagerStateUrlFor($system, $module), [
        ...$payload,
        'content' => formationManagerDocument(),
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);
})->with([
    'empty name' => [['name' => '']],
    'whitespace name' => [['name' => '   ']],
    'numeric name' => [['name' => 123]],
    'array name' => [['name' => ['label']]],
    'too long name' => [['name' => str_repeat('a', 256)]],
]);

// ── Authorization ────────────────────────────────────────────────────────────

test('a system member without module content access is forbidden', function (string $method): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();

    actingAs($member);

    $this->$method(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertForbidden();
})->with([
    'get' => ['getJson'],
    'put' => ['putJson'],
]);

test('a user with no membership or subscription is forbidden', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs(User::factory()->create());

    getJson(formationManagerStateUrlFor($system, $module))->assertForbidden();
});

test('a subscriber on a module with no released version is forbidden', function (string $method): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->for($module)->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    $this->$method(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertForbidden();
})->with([
    'get' => ['getJson'],
    'put' => ['putJson'],
]);

test('a system admin cannot read or save a module with no released version', function (string $method): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();

    actingAs($admin);

    $this->$method(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertForbidden();
})->with([
    'get' => ['getJson'],
    'put' => ['putJson'],
]);

test('a system admin can read and save without a module subscription', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->for($module)->released()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();

    actingAs($admin);

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertExactJson(['data' => null]);

    putJson(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertSuccessful();

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertJsonPath('data.content.version', 1);
});

test('a super admin can read and save without membership or subscription', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs(User::factory()->superAdmin()->create());

    getJson(formationManagerStateUrlFor($system, $module))
        ->assertSuccessful()
        ->assertExactJson(['data' => null]);

    putJson(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertSuccessful();
});

test('scoped route bindings reject a module from another system', function (string $method): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $module = Module::factory()->for($otherSystem)->create();
    $user = formationManagerSubscriberFor($otherSystem, $module);

    actingAs($user);

    $this->$method(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertNotFound();
})->with([
    'get' => ['getJson'],
    'put' => ['putJson'],
]);

test('deleting a module cascades its tool states', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);
    $response = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertSuccessful();

    $module->delete();

    assertDatabaseMissing('tool_states', ['id' => $response->json('data.id')]);
});

test('deleting a user cascades their tool states', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = formationManagerSubscriberFor($system, $module);

    actingAs($user);
    $response = putJson(formationManagerStateUrlFor($system, $module), [
        'content' => formationManagerDocument(),
    ])->assertSuccessful();

    $user->delete();

    assertDatabaseMissing('tool_states', ['id' => $response->json('data.id')]);
});

test('tool state casts content to an array and exposes user and module relations', function (): void {
    $state = ToolState::factory()->create([
        'tool' => 'formation-manager',
        'content' => ['version' => 1, 'sides' => []],
    ]);

    expect($state->content)->toBe(['version' => 1, 'sides' => []])
        ->and($state->user->id)->toBe($state->user_id)
        ->and($state->module->id)->toBe($state->module_id)
        ->and($state->user->toolStates->pluck('id')->all())->toContain($state->id)
        ->and($state->module->toolStates->pluck('id')->all())->toContain($state->id);
});
