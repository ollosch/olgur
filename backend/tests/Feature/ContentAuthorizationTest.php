<?php

declare(strict_types=1);

use App\Enums\DraftChangeClassification;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

dataset('content authorization matrix roles', [
    'member',
    'subscriber',
    'proofreader',
    'editor elsewhere',
    'module editor',
    'system admin',
    'super admin',
]);

function contentAuthorizationUser(string $role, System $system, Module $module, Module $otherModule): User
{
    if ($role === 'super admin') {
        return User::factory()->superAdmin()->create();
    }

    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'admin' => $role === 'system admin',
        'proofreader' => $role === 'proofreader',
    ]);

    match ($role) {
        'member', 'system admin' => null,
        'subscriber' => Subscription::factory()->for($user)->for($module)->create(['editor' => false]),
        'proofreader' => Subscription::factory()->for($user)->for($module)->create(['editor' => false]),
        'editor elsewhere' => [
            Subscription::factory()->for($user)->for($module)->create(['editor' => false]),
            Subscription::factory()->for($user)->for($otherModule)->editor()->create(),
        ],
        'module editor' => Subscription::factory()->for($user)->for($module)->editor()->create(),
        default => throw new InvalidArgumentException('Unknown content authorization role: '.$role),
    };

    return $user;
}

/**
 * @return array{viewDraft: bool, edit: bool}
 */
function contentAuthorizationExpectation(string $role): array
{
    return match ($role) {
        'member', 'subscriber', 'proofreader' => ['viewDraft' => false, 'edit' => false],
        'editor elsewhere' => ['viewDraft' => true, 'edit' => false],
        'module editor', 'system admin', 'super admin' => ['viewDraft' => true, 'edit' => true],
        default => throw new InvalidArgumentException('Unknown content authorization role: '.$role),
    };
}

function contentAuthorizationListUrl(System $system, Module $module, string $kind): string
{
    $base = '/api/systems/'.$system->id.'/modules/'.$module->id;

    return match ($kind) {
        'rules' => $base.'/rules',
        'index entries' => $base.'/index-entries',
        'game data' => $base.'/game-data',
        default => throw new InvalidArgumentException('Unknown content kind: '.$kind),
    };
}

/**
 * Seed one draft record and return every content route and valid payloads.
 *
 * @return array{
 *     list: string,
 *     create: string,
 *     update: string,
 *     delete: string,
 *     createPayload: array<string, mixed>,
 *     updatePayload: array<string, mixed>
 * }
 */
function contentAuthorizationEndpoints(System $system, Module $module, string $kind): array
{
    $base = '/api/systems/'.$system->id.'/modules/'.$module->id;

    if ($kind === 'rules') {
        $rule = Rule::factory()->for($module)->create([
            'number' => 'A.1',
            'title' => 'Original Rule',
            'content' => 'Original content.',
            'sort_order' => 1,
        ]);

        return [
            'list' => $base.'/rules',
            'create' => $base.'/rules',
            'update' => $base.'/rules/'.$rule->id,
            'delete' => $base.'/rules/'.$rule->id,
            'createPayload' => ['parent_id' => null, 'number' => 'B.1', 'title' => 'Created Rule', 'content' => 'Created content.', 'sort_order' => 2],
            'updatePayload' => ['parent_id' => null, 'number' => 'A.1', 'title' => 'Updated Rule', 'content' => 'Updated content.', 'sort_order' => 1],
        ];
    }

    if ($kind === 'index entries') {
        $entry = IndexEntry::factory()->for($module)->create([
            'term' => 'Original Term',
            'definition' => 'Original definition.',
            'notes' => '',
            'relations' => ['rule_refs' => [], 'see_also' => []],
        ]);

        return [
            'list' => $base.'/index-entries',
            'create' => $base.'/index-entries',
            'update' => $base.'/index-entries/'.$entry->id,
            'delete' => $base.'/index-entries/'.$entry->id,
            'createPayload' => [
                'parent_id' => null,
                'term' => 'Created Term',
                'definition' => 'Created definition.',
                'notes' => '',
                'relations' => ['rule_refs' => [], 'see_also' => []],
            ],
            'updatePayload' => [
                'parent_id' => null,
                'term' => 'Updated Term',
                'definition' => 'Updated definition.',
                'notes' => '',
                'relations' => ['rule_refs' => [], 'see_also' => []],
            ],
        ];
    }

    $gameDatum = GameDatum::factory()->for($module)->create([
        'type' => 'vehicle',
        'slug' => 'original',
        'name' => 'Original Game Data',
        'content' => ['name' => 'Original Game Data'],
    ]);

    return [
        'list' => $base.'/game-data',
        'create' => $base.'/game-data',
        'update' => $base.'/game-data/'.$gameDatum->id,
        'delete' => $base.'/game-data/'.$gameDatum->id,
        'createPayload' => ['type' => 'vehicle', 'slug' => 'created', 'name' => 'Created Game Data', 'content' => ['name' => 'Created Game Data']],
        'updatePayload' => ['type' => 'vehicle', 'slug' => 'original', 'name' => 'Updated Game Data', 'content' => ['updated' => true]],
    ];
}

test('content authorization preserves the role matrix for every content kind', function (string $role, string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentAuthorizationUser($role, $system, $module, $otherModule);
    $expected = contentAuthorizationExpectation($role);
    $endpoints = contentAuthorizationEndpoints($system, $module, $kind);

    actingAs($user);

    $readStatus = $expected['viewDraft'] ? 200 : 403;
    $createStatus = $expected['edit'] ? 201 : 403;
    $writeStatus = $expected['edit'] ? 200 : 403;
    $deleteStatus = $expected['edit'] ? 204 : 403;

    getJson($endpoints['list'])->assertStatus($readStatus);

    postJson($endpoints['create'], $endpoints['createPayload'])->assertStatus($createStatus);
    patchJson($endpoints['update'], $endpoints['updatePayload'])->assertStatus($writeStatus);
    deleteJson($endpoints['delete'])->assertStatus($deleteStatus);
})->with('content authorization matrix roles')->with(['rules', 'index entries', 'game data']);

test('a module editor cannot read draft content from an unsubscribed module', function (string $kind): void {
    $system = System::factory()->create();
    $target = Module::factory()->for($system)->create();
    $edited = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($edited)->editor()->create();

    actingAs($editor);

    getJson(contentAuthorizationListUrl($system, $target, $kind))->assertForbidden();
})->with(['rules', 'index entries', 'game data']);

test('an editor role in another system does not grant draft access here', function (string $kind): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $target = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Membership::factory()->for($editor)->for($otherSystem)->create();
    Subscription::factory()->for($editor)->for($target)->create(['editor' => false]);
    Subscription::factory()->for($editor)->for($otherModule)->editor()->create();

    actingAs($editor);

    getJson(contentAuthorizationListUrl($system, $target, $kind))->assertForbidden();
})->with(['rules', 'index entries', 'game data']);

test('a module editor can read draft content of a subscribed core module', function (string $kind): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $edited = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($edited)->editor()->create();
    Subscription::factory()->for($editor)->for($core)->create(['editor' => false]);

    actingAs($editor);

    getJson(contentAuthorizationListUrl($system, $core, $kind))->assertSuccessful();
})->with(['rules', 'index entries', 'game data']);

test('draft change authorization requires module edit rights for every role', function (string $role): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $user = contentAuthorizationUser($role, $system, $module, $otherModule);
    $expected = contentAuthorizationExpectation($role);
    $rule = Rule::factory()->for($module)->create();
    $change = ModuleDraftChange::factory()->create([
        'module_id' => $module->id,
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
    ]);

    actingAs($user);

    $status = $expected['edit'] ? 200 : 403;

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/draft-changes')
        ->assertStatus($status);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/draft-changes/'.$change->id, [
        'classification' => 'typo',
    ])->assertStatus($status);
})->with('content authorization matrix roles');
