<?php

declare(strict_types=1);

use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

dataset('draft content kinds', [
    'rules',
    'index entries',
    'game data',
]);

/**
 * Seed one draft record and return the draft collection URL for the given kind.
 */
function draftContentEndpointUrl(System $system, Module $module, string $kind): string
{
    $base = '/api/systems/'.$system->id.'/modules/'.$module->id;

    match ($kind) {
        'rules' => Rule::factory()->for($module)->create(),
        'index entries' => IndexEntry::factory()->for($module)->create(),
        'game data' => GameDatum::factory()->for($module)->create(),
    };

    return match ($kind) {
        'rules' => $base.'/rules',
        'index entries' => $base.'/index-entries',
        'game data' => $base.'/game-data',
    };
}

test('an ordinary subscriber cannot read draft content', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create(['editor' => false]);

    actingAs($subscriber);

    $list = draftContentEndpointUrl($system, $module, $kind);

    getJson($list)->assertForbidden();
})->with('draft content kinds');

test('a module editor can read draft content in the module they edit', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($module)->editor()->create();

    actingAs($editor);

    $list = draftContentEndpointUrl($system, $module, $kind);

    getJson($list)->assertSuccessful();
})->with('draft content kinds');

test('an editor can read draft content in another module they subscribe to', function (string $kind): void {
    $system = System::factory()->create();
    $target = Module::factory()->for($system)->create();
    $edited = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($edited)->editor()->create();
    Subscription::factory()->for($editor)->for($target)->create(['editor' => false]);

    actingAs($editor);

    $list = draftContentEndpointUrl($system, $target, $kind);

    getJson($list)->assertSuccessful();
})->with('draft content kinds');

test('an editor can read draft content in the Core module', function (string $kind): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $edited = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($edited)->editor()->create();
    Subscription::factory()->for($editor)->for($core)->create(['editor' => false]);

    actingAs($editor);

    $list = draftContentEndpointUrl($system, $core, $kind);

    getJson($list)->assertSuccessful();
})->with('draft content kinds');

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

    $list = draftContentEndpointUrl($system, $target, $kind);

    getJson($list)->assertForbidden();
})->with('draft content kinds');

test('an editor cannot read draft content in an unsubscribed module', function (string $kind): void {
    $system = System::factory()->create();
    $target = Module::factory()->for($system)->create();
    $edited = Module::factory()->for($system)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($edited)->editor()->create();

    actingAs($editor);

    $list = draftContentEndpointUrl($system, $target, $kind);

    getJson($list)->assertForbidden();
})->with('draft content kinds');

test('a legacy proofreader flag grants no draft read', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    Subscription::factory()->for($proofreader)->for($module)->create(['editor' => false]);

    actingAs($proofreader);

    $list = draftContentEndpointUrl($system, $module, $kind);

    getJson($list)->assertForbidden();
})->with('draft content kinds');

test('a system admin without a subscription can read draft content', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();

    actingAs($admin);

    $list = draftContentEndpointUrl($system, $module, $kind);

    getJson($list)->assertSuccessful();
})->with('draft content kinds');

test('a super admin can read draft content', function (string $kind): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $admin = User::factory()->superAdmin()->create();

    actingAs($admin);

    $list = draftContentEndpointUrl($system, $module, $kind);

    getJson($list)->assertSuccessful();
})->with('draft content kinds');

test('a module without a release never falls back to draft content', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create(['editor' => false]);
    Rule::factory()->for($module)->create();

    actingAs($subscriber);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertForbidden();

    getJson('/api/systems/'.$system->id.'/manifest')
        ->assertSuccessful()
        ->assertJsonPath('data.modules.0.content', null);
});
