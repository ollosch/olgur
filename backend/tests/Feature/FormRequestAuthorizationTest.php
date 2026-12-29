<?php

declare(strict_types=1);

use App\Enums\DraftChangeClassification;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\putJson;

test('unauthorized rule writes with malformed, duplicate, and unknown-parent payloads are forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $existing = Rule::factory()->for($module)->create(['number' => 'A.1']);
    $rule = Rule::factory()->for($module)->create(['number' => 'A.2']);

    actingAs($user);

    $malformed = [
        'parent_id' => 'unknown-parent',
        'number' => $existing->number,
        'title' => ['not-a-string'],
        'content' => ['not-a-string'],
        'sort_order' => 'first',
        'classification' => 'bogus',
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $malformed)
        ->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, $malformed)
        ->assertForbidden();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'mode' => 'bogus',
        'classification' => 'bogus',
    ])->assertForbidden();
});

test('unauthorized index entry writes with malformed, duplicate, and unknown-parent payloads are forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $existing = IndexEntry::factory()->for($module)->create(['term' => 'Ambush']);
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Assault']);

    actingAs($user);

    $malformed = [
        'parent_id' => 'unknown-parent',
        'term' => $existing->term,
        'definition' => ['not-a-string'],
        'notes' => ['not-a-string'],
        'relations' => ['rule_refs' => 'not-an-array', 'see_also' => 'not-an-array'],
        'classification' => 'bogus',
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $malformed)
        ->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $malformed)
        ->assertForbidden();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'mode' => 'bogus',
        'classification' => 'bogus',
    ])->assertForbidden();
});

test('unauthorized game datum writes with malformed, duplicate, and unknown-parent payloads are forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $existing = GameDatum::factory()->for($module)->create();
    $gameDatum = GameDatum::factory()->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', [
        'type' => 'bogus',
        'slug' => $existing->slug,
        'name' => ['not-a-string'],
        'content' => 'not-an-array',
        'classification' => 'bogus',
    ])->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'type' => 'bogus',
        'slug' => $existing->slug,
        'name' => ['not-a-string'],
        'content' => 'not-an-array',
        'classification' => 'bogus',
    ])->assertForbidden();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
        'classification' => 'bogus',
    ])->assertForbidden();
});

test('unauthorized system updates with malformed and duplicate payloads are forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create(['slug' => 'mine']);
    $other = System::factory()->create(['slug' => 'taken']);

    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $other->slug,
        'name' => ['not-a-string'],
        'description' => null,
        'config' => ['unknown_key' => true, 'cover_image' => 'not-a-url'],
    ])->assertForbidden();
});

test('unauthorized module writes with malformed and duplicate payloads are forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create(['slug' => 'mine']);
    Module::factory()->for($system)->create(['slug' => 'taken']);

    actingAs($user);

    $malformed = [
        'slug' => 'taken',
        'name' => ['not-a-string'],
        'description' => null,
        'config' => ['cover_image' => 'not-a-url'],
        'is_core' => 'not-a-boolean',
        'sort_order' => -1,
    ];

    postJson('/api/systems/'.$system->id.'/modules', $malformed)
        ->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id, $malformed)
        ->assertForbidden();
});

test('unauthorized membership writes with unknown-user and malformed payloads are forbidden before validation', function (): void {
    Config::set('payments.stubbed', false);

    $system = System::factory()->create();
    $member = User::factory()->create();
    $membership = Membership::factory()->for($member)->for($system)->create(['admin' => false]);

    actingAs($member);

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => 'unknown-user',
        'admin' => 'not-a-boolean',
        'config' => 'not-an-array',
    ])->assertForbidden();

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => ['not-a-string'],
        'config' => [],
    ])->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, [
        'admin' => 'not-a-boolean',
    ])->assertForbidden();
});

test('unauthorized subscription writes with unknown-user and malformed payloads are forbidden before validation', function (): void {
    Config::set('payments.stubbed', false);

    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = User::factory()->create();
    $subscription = Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions', [
        'user_id' => 'unknown-user',
        'editor' => 'not-a-boolean',
    ])->assertForbidden();

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions', [
        'user_id' => ['not-a-string'],
    ])->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions/'.$subscription->id, [
        'editor' => 'not-a-boolean',
    ])->assertForbidden();
});

test('unauthorized module version writes with malformed and duplicate payloads are forbidden before validation', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->for($module)->released()->create(['version_string' => '1.0.0']);
    $version = ModuleVersion::factory()->for($module)->released()->create(['version_string' => '1.1.0']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions', [
        'version_string' => '1.0.0',
        'notes' => ['not-a-string'],
        'expected_draft_revision' => 'not-an-integer',
        'release_notes' => 'not-an-array',
    ])->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions/'.$version->id.'/amend', [
        'entity_type' => 'bogus',
        'entity_id' => ['not-a-string'],
        'expected_revision' => -1,
        'content' => 'not-an-array',
    ])->assertForbidden();
});

test('ineligible proofread callers are forbidden before entity resolution and validation', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create();

    actingAs($subscriber);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'bogus',
        'entity_id' => 'not-a-ulid',
    ])->assertForbidden();

    deleteJson('/api/systems/'.$system->id.'/proofreads/bogus/not-a-ulid')
        ->assertForbidden();
});

test('unauthorized draft change reclassification with malformed classification is forbidden', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $change = ModuleDraftChange::factory()->create([
        'module_id' => $module->id,
        'entity_id' => $rule->id,
        'classification' => DraftChangeClassification::Semantic,
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/draft-changes/'.$change->id, [
        'classification' => 'bogus',
    ])->assertForbidden();
});

test('unauthorized tool state update with malformed content is forbidden before validation', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    ModuleVersion::factory()->for($module)->released()->create();

    actingAs($user);

    putJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/formation-manager-state', [
        'name' => ['not-a-string'],
        'content' => [],
    ])->assertForbidden();
});

test('unauthorized rule store runs no validation query against the rules table', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $existing = Rule::factory()->for($module)->create(['number' => 'A.1']);

    actingAs($user);

    $queries = [];

    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'parent_id' => $existing->id,
        'number' => $existing->number,
        'title' => 'Duplicate',
        'content' => 'Content.',
        'sort_order' => 1,
    ])->assertForbidden();

    expect($queries)->not->toBeEmpty()
        ->and(collect($queries)->filter(fn (string $sql): bool => str_contains($sql, 'rules'))->all())->toBe([]);
});

test('unauthorized membership store runs no validation query against the users table', function (): void {
    Config::set('payments.stubbed', false);

    $system = System::factory()->create();
    $user = User::factory()->create();
    actingAs($user);

    $queries = [];

    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => 'unknown-user',
        'config' => [],
    ])->assertForbidden();

    expect($queries)->not->toBeEmpty()
        ->and(collect($queries)->filter(fn (string $sql): bool => str_contains($sql, 'users'))->all())->toBe([]);
});
