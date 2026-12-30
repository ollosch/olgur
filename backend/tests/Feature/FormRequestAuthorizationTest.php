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
use Illuminate\Auth\Access\Events\GateEvaluated;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Event;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\putJson;

test('unauthorized writes with malformed payloads are forbidden before validation', function (string $resource): void {
    $user = User::factory()->create();
    $system = System::factory()->create(['slug' => 'mine']);
    $module = Module::factory()->for($system)->create(['slug' => 'mine']);

    switch ($resource) {
        case 'rules':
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

            break;

        case 'index entries':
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

            break;

        case 'game data':
            $existing = GameDatum::factory()->for($module)->create();
            $gameDatum = GameDatum::factory()->for($module)->create();

            actingAs($user);

            $malformed = [
                'type' => 'bogus',
                'slug' => $existing->slug,
                'name' => ['not-a-string'],
                'content' => 'not-an-array',
                'classification' => 'bogus',
            ];

            postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data', $malformed)
                ->assertForbidden();

            patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, $malformed)
                ->assertForbidden();

            deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data/'.$gameDatum->id, [
                'classification' => 'bogus',
            ])->assertForbidden();

            break;

        case 'systems':
            $other = System::factory()->create(['slug' => 'taken']);

            actingAs($user);

            patchJson('/api/systems/'.$system->id, [
                'slug' => $other->slug,
                'name' => ['not-a-string'],
                'description' => null,
                'config' => ['unknown_key' => true, 'cover_image' => 'not-a-url'],
            ])->assertForbidden();

            break;

        case 'modules':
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

            break;

        case 'memberships':
            Config::set('payments.stubbed', false);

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

            break;

        case 'subscriptions':
            Config::set('payments.stubbed', false);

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

            break;

        case 'module versions':
            ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '1.0.0']);
            $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '1.1.0']);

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

            break;

        default:
            throw new InvalidArgumentException('Unknown unauthorized write resource: '.$resource);
    }
})->with([
    'rules',
    'index entries',
    'game data',
    'systems',
    'modules',
    'memberships',
    'subscriptions',
    'module versions',
]);

test('proofread create and delete authorize once with the create and delete abilities', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    Subscription::factory()->for($proofreader)->for($module)->create();

    $abilities = [];
    Event::listen(GateEvaluated::class, function (GateEvaluated $event) use (&$abilities): void {
        $abilities[] = $event->ability;
    });

    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    expect($abilities)->toBe(['create']);

    $abilities = [];

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertNoContent();

    expect($abilities)->toBe(['delete']);
});

test('authorized form request writes evaluate the gate once per request', function (): void {
    $admin = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->create();

    $abilities = [];
    Event::listen(GateEvaluated::class, function (GateEvaluated $event) use (&$abilities): void {
        $abilities[] = $event->ability;
    });

    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/modules', [
        'slug' => 'gate-module',
        'name' => 'Gate Module',
        'description' => '',
        'config' => [],
        'is_core' => false,
        'sort_order' => 1,
    ])->assertCreated();
    expect($abilities)->toBe(['create']);

    $abilities = [];

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id, [
        'name' => 'Updated Gate Module',
        'description' => '',
        'config' => [],
        'sort_order' => 0,
    ])->assertSuccessful();
    expect($abilities)->toBe(['update']);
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
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    putJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/formation-manager-state', [
        'name' => ['not-a-string'],
        'content' => [],
    ])->assertForbidden();
});
