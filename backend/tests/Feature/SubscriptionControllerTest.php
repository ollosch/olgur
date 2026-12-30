<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Facades\Config;
use Tests\Support\ApiRoutes;
use Tests\Support\ModelFixtures;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

// ── Helpers ───────────────────────────────────────────────────────────────────

function subscriptionUrl(System $system, Module $module, ?Subscription $subscription = null): string
{
    $base = '/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions';

    return $subscription instanceof Subscription ? $base.'/'.$subscription->id : $base;
}

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $subscription = Subscription::factory()->for($module)->create();

    ApiRoutes::assertUnauthenticated($this, $method, $path, [
        '{system}' => $system->id,
        '{module}' => $module->id,
        '{subscription}' => $subscription->id,
    ]);
})->with(ApiRoutes::moduleCollection('subscriptions', 'subscription'));

// ── module subscriptions index ───────────────────────────────────────────────

test('system admin can list all subscriptions for a module', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();
    Subscription::factory()->for($module)->count(3)->create();
    actingAs($admin);

    $response = getJson(subscriptionUrl($system, $module))->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('module editor can list all subscriptions for a module', function (): void {
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $editor = User::factory()->create();
    Subscription::factory()->for($editor)->for($module)->create(['editor' => true]);
    Subscription::factory()->for($module)->count(2)->create();
    actingAs($editor);

    $response = getJson(subscriptionUrl($system, $module))->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('regular subscriber cannot list all subscriptions for a module', function (): void {
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $user = User::factory()->create();
    Subscription::factory()->for($user)->for($module)->create(['editor' => false]);
    actingAs($user);

    getJson(subscriptionUrl($system, $module))->assertForbidden();
});

test('non-subscriber cannot list subscriptions for a module', function (): void {
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    actingAs(User::factory()->create());

    getJson(subscriptionUrl($system, $module))->assertForbidden();
});

// ── store (subscribe) ────────────────────────────────────────────────────────

test('user cannot subscribe themselves to a module', function (): void {
    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    actingAs($user);

    postJson(subscriptionUrl($system, $module))->assertForbidden();
});

test('system admin can subscribe another user to a module', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();
    $module = Module::factory()->for($system)->core()->create();
    actingAs($admin);

    $response = postJson(subscriptionUrl($system, $module), ['user_id' => $member->id])
        ->assertSuccessful();

    $response->assertJsonPath('data.user_id', $member->id)
        ->assertJsonPath('data.editor', false);
    assertDatabaseHas('subscriptions', [
        'user_id' => $member->id,
        'module_id' => $module->id,
        'editor' => false,
    ]);
});

test('system admin can subscribe another user as editor on create', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();
    $module = Module::factory()->for($system)->core()->create();
    actingAs($admin);

    $response = postJson(subscriptionUrl($system, $module), [
        'user_id' => $member->id,
        'editor' => true,
    ])->assertSuccessful();

    $response->assertJsonPath('data.user_id', $member->id)
        ->assertJsonPath('data.editor', true);
    assertDatabaseHas('subscriptions', [
        'user_id' => $member->id,
        'module_id' => $module->id,
        'editor' => true,
    ]);
});

test('regular user cannot subscribe another user to a module', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    $other = User::factory()->create();
    $module = Module::factory()->for($system)->core()->create();
    actingAs($user);

    postJson(subscriptionUrl($system, $module), ['user_id' => $other->id])->assertForbidden();
});

test('system admin can subscribe a member to an expansion when they have the core subscription', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($core)->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $expansion), ['user_id' => $user->id])->assertSuccessful();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);
});

test('system admin can subscribe a member to an expansion when no core module exists', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $expansion), ['user_id' => $user->id])->assertSuccessful();
});

test('subscribing a member to an expansion auto-subscribes them to core', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $expansion), ['user_id' => $user->id])->assertSuccessful();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('admin granting editor on an expansion leaves the auto-subscribed core non-editor', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $expansion), [
        'user_id' => $user->id,
        'editor' => true,
    ])->assertSuccessful();

    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $expansion->id,
        'editor' => true,
    ]);
    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $core->id,
        'editor' => false,
    ]);
});

test('system admin cannot subscribe a user who is not a member', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $module), ['user_id' => $user->id])->assertUnprocessable();
});

test('subscribing twice returns 409', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $module), ['user_id' => $user->id])
        ->assertConflict();
});

test('store returns 404 for unknown system', function (): void {
    $module = Module::factory()->create();
    actingAs(User::factory()->create());

    postJson('/api/systems/nonexistent/modules/'.$module->id.'/subscriptions')->assertNotFound();
});

test('store returns 404 for unknown module', function (): void {
    $system = System::factory()->create();
    actingAs(User::factory()->create());

    postJson('/api/systems/'.$system->id.'/modules/nonexistent/subscriptions')->assertNotFound();
});

// ── update (toggle editor) ───────────────────────────────────────────────────

test('system admin can promote a subscription to editor', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $module = Module::factory()->for($system)->core()->create();
    $subscription = Subscription::factory()->for($member)->for($module)->create(['editor' => false]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => true])
        ->assertSuccessful()
        ->assertJsonPath('data.editor', true);

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => true]);
});

test('system admin can demote a subscription from editor', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $module = Module::factory()->for($system)->core()->create();
    $subscription = Subscription::factory()->for($member)->for($module)->create(['editor' => true]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => false])
        ->assertSuccessful()
        ->assertJsonPath('data.editor', false);

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => false]);
});

test('updating editor role does not auto-set or clear the stored proofreader flag', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();

    $withoutFlag = User::factory()->create();
    $withoutFlagMembership = Membership::factory()->for($withoutFlag)->for($system)->create([
        'admin' => false,
        'proofreader' => false,
    ]);
    $withoutFlagSubscription = Subscription::factory()->for($withoutFlag)->for($module)->create([
        'editor' => false,
    ]);

    $explicitFlag = User::factory()->create();
    $explicitFlagMembership = Membership::factory()->for($explicitFlag)->for($system)->create([
        'admin' => false,
        'proofreader' => true,
    ]);
    $explicitFlagSubscription = Subscription::factory()->for($explicitFlag)->for($module)->create([
        'editor' => false,
    ]);

    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $withoutFlagSubscription), ['editor' => true])
        ->assertSuccessful();
    assertDatabaseHas('memberships', [
        'id' => $withoutFlagMembership->id,
        'proofreader' => false,
    ]);

    patchJson(subscriptionUrl($system, $module, $withoutFlagSubscription), ['editor' => false])
        ->assertSuccessful();
    assertDatabaseHas('memberships', [
        'id' => $withoutFlagMembership->id,
        'proofreader' => false,
    ]);

    patchJson(subscriptionUrl($system, $module, $explicitFlagSubscription), ['editor' => true])
        ->assertSuccessful();
    assertDatabaseHas('memberships', [
        'id' => $explicitFlagMembership->id,
        'proofreader' => true,
    ]);

    patchJson(subscriptionUrl($system, $module, $explicitFlagSubscription), ['editor' => false])
        ->assertSuccessful();
    assertDatabaseHas('memberships', [
        'id' => $explicitFlagMembership->id,
        'proofreader' => true,
    ]);
});

test('update requires editor field', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $module = Module::factory()->for($system)->core()->create();
    $subscription = Subscription::factory()->for($member)->for($module)->create();
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['editor']);
});

test('regular user cannot update a subscription', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    $module = Module::factory()->for($system)->core()->create();
    $subscription = Subscription::factory()->for($user)->for($module)->create();
    actingAs($user);

    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => true])->assertForbidden();
});

test('system admin cannot update a subscription from another module of the same system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();
    $otherModule = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($otherModule)->create(['editor' => false]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => true])
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => false]);
});

test('system admin cannot update a subscription from another system via their module URL', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $subscription = Subscription::factory()->for($otherModule)->create(['editor' => false]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => true])
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => false]);
});

test('module binding is scoped to the route system for subscription updates', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $subscription = Subscription::factory()->for($otherModule)->create(['editor' => false]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $otherModule, $subscription), ['editor' => true])
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => false]);
});

test('cross-module subscription update is rejected before validation and authorization', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();
    $otherModule = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($otherModule)->create(['editor' => false]);
    actingAs($admin);

    patchJson(subscriptionUrl($system, $module, $subscription), [])
        ->assertNotFound();
    patchJson(subscriptionUrl($system, $module, $subscription), ['editor' => 'not-a-boolean'])
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id, 'editor' => false]);
});

test('update returns 404 for unknown subscription', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->core()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions/nonexistent', ['editor' => true])
        ->assertNotFound();
});

// ── destroy (unsubscribe) ────────────────────────────────────────────────────

test('user cannot unsubscribe themselves from a module', function (): void {
    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $subscription = Subscription::factory()->for($user)->for($module)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $module, $subscription))->assertForbidden();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $module->id]);
});

test('admin cannot unsubscribe a member from core when expansion subscriptions exist', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansionA = Module::factory()->for($system)->create();
    $expansionB = Module::factory()->for($system)->create();
    $coreSubscription = Subscription::factory()->for($member)->for($core)->create();
    Subscription::factory()->for($member)->for($expansionA)->create();
    Subscription::factory()->for($member)->for($expansionB)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $core, $coreSubscription))->assertUnprocessable()
        ->assertJsonValidationErrors(['module_id']);

    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $core->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $expansionA->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $expansionB->id]);
});

test('unsubscribing a member from an expansion does not affect their core subscription', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Subscription::factory()->for($member)->for($core)->create();
    $expansionSubscription = Subscription::factory()->for($member)->for($expansion)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $expansion, $expansionSubscription))->assertNoContent();

    assertDatabaseMissing('subscriptions', ['user_id' => $member->id, 'module_id' => $expansion->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $core->id]);
});

test('user cannot unsubscribe another user', function (): void {
    $user = User::factory()->create();
    $other = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $subscription = Subscription::factory()->for($other)->for($module)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $module, $subscription))->assertForbidden();
});

test('system admin can unsubscribe another user', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($member)->for($module)->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $module, $subscription))->assertNoContent();

    assertDatabaseMissing('subscriptions', ['id' => $subscription->id]);
});

test('system admin cannot remove a subscription from another module of the same system', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $otherModule = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($member)->for($otherModule)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $module, $subscription))
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id]);
});

test('system admin cannot remove a subscription from another system via their module URL', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $subscription = Subscription::factory()->for($member)->for($otherModule)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $module, $subscription))
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id]);
});

test('module binding is scoped to the route system for subscription deletes', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $subscription = Subscription::factory()->for($member)->for($otherModule)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $otherModule, $subscription))
        ->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id]);
});

test('destroy returns 404 for unknown subscription', function (): void {
    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithCoreModule();
    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/subscriptions/nonexistent')
        ->assertNotFound();
});

test('admin cannot unsubscribe a member from core in a system without global rule numbers', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    $coreSubscription = Subscription::factory()->for($member)->for($core)->create();
    Subscription::factory()->for($member)->for($expansion)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $core, $coreSubscription))->assertUnprocessable()
        ->assertJsonValidationErrors(['module_id']);

    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $core->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $expansion->id]);
});

// ── Feature 10: unsubscribe leaves membership config untouched ───────────────

test('admin cannot unsubscribe a member from core even when no expansion subscriptions exist', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->core()->create();
    $coreSubscription = Subscription::factory()->for($member)->for($core)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $core, $coreSubscription))->assertUnprocessable()
        ->assertJsonValidationErrors(['module_id']);

    assertDatabaseHas('subscriptions', ['user_id' => $member->id, 'module_id' => $core->id]);
});

test('subscribing to expansion in a system with module-local rule numbers auto-subscribes to core', function (): void {
    $user = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $expansion), ['user_id' => $user->id])->assertSuccessful();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('unsubscribing a member without a membership does not throw', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($member)->for($expansion)->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $expansion, $subscription))->assertNoContent();
});

test('unsubscribing preserves other config keys like bookmarks', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($member)->for($expansion)->create();
    $bookmark = ['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1'];
    Membership::factory()->for($member)->for($system)->create([
        'config' => ['bookmarks' => [$bookmark]],
    ]);
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $expansion, $subscription))->assertNoContent();

    $membership = Membership::query()
        ->where('user_id', $member->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership?->config?->bookmarks ?? [])->toBe([$bookmark]);
});

test('unsubscribing from the selected module clears selected_module_id', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($member)->for($expansion)->create();
    Membership::factory()->for($member)->for($system)->create([
        'config' => ['selected_module_id' => $expansion->id],
    ]);
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $expansion, $subscription))->assertNoContent();

    $membership = Membership::query()
        ->where('user_id', $member->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership?->config?->selectedModuleId)->toBeNull();
});

test('unsubscribing from another module preserves selected_module_id', function (): void {
    $member = User::factory()->create();
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $selected = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $otherSubscription = Subscription::factory()->for($member)->for($other)->create();
    Membership::factory()->for($member)->for($system)->create([
        'config' => ['selected_module_id' => $selected->id],
    ]);
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson(subscriptionUrl($system, $other, $otherSubscription))->assertNoContent();

    $membership = Membership::query()
        ->where('user_id', $member->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership?->config?->selectedModuleId)->toBe($selected->id);
});

// ── self-service subscribe (stubbed payments) ────────────────────────────────

test('self-subscribe is refused when stubbed payments are disabled', function (): void {
    Config::set('payments.stubbed', false);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    postJson(subscriptionUrl($system, $module))->assertForbidden();

    assertDatabaseMissing('subscriptions', ['user_id' => $user->id, 'module_id' => $module->id]);
});

test('self-subscribe is refused when stubbed payments are disabled even for an existing subscription', function (): void {
    Config::set('payments.stubbed', false);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    actingAs($user);

    postJson(subscriptionUrl($system, $module))->assertForbidden();
});

test('self-subscribe grants a subscription when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    postJson(subscriptionUrl($system, $module))
        ->assertSuccessful()
        ->assertJsonPath('data.user_id', $user->id)
        ->assertJsonPath('data.module_id', $module->id);

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $module->id]);
});

test('self-subscribe auto-subscribes core for expansions when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    postJson(subscriptionUrl($system, $expansion))->assertSuccessful();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);
    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('self-subscribe is idempotent when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $first = postJson(subscriptionUrl($system, $module))->assertSuccessful();
    $subscriptionId = $first->json('data.id');

    postJson(subscriptionUrl($system, $module))
        ->assertSuccessful()
        ->assertJsonPath('data.id', $subscriptionId);

    expect(Subscription::query()
        ->where('user_id', $user->id)
        ->where('module_id', $module->id)
        ->count())->toBe(1);
});

test('self-subscribe is rejected for non-members when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    actingAs($user);

    postJson(subscriptionUrl($system, $module))->assertUnprocessable();

    assertDatabaseMissing('subscriptions', ['user_id' => $user->id, 'module_id' => $module->id]);
});

test('self-subscribe cannot grant editor when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = postJson(subscriptionUrl($system, $module), ['editor' => true])
        ->assertSuccessful();

    expect($response->json('data.editor'))->toBeFalsy();

    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $module->id,
        'editor' => false,
    ]);
});

test('self-subscribe strips editor even when the caller supplies their own user_id', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    [$system, $module] = ModelFixtures::systemWithModule();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = postJson(subscriptionUrl($system, $module), [
        'user_id' => $user->id,
        'editor' => true,
    ])->assertSuccessful();

    expect($response->json('data.editor'))->toBeFalse();

    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $module->id,
        'editor' => false,
    ]);
});

test('admin adding an existing subscriber still conflicts when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $admin = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($member)->for($module)->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $module), ['user_id' => $member->id])->assertConflict();
});

test('admin self-subscribe duplicate still conflicts when stubbed payments are disabled', function (): void {
    Config::set('payments.stubbed', false);

    $admin = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($admin)->for($module)->create();
    actingAs($admin);

    postJson(subscriptionUrl($system, $module))->assertConflict();
});

// ── self-service unsubscribe (stubbed payments) ──────────────────────────────

test('self-unsubscribe removes a non-core subscription when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($expansion)->create();
    Membership::factory()->for($user)->for($system)->create([
        'config' => ['selected_module_id' => $expansion->id],
    ]);
    actingAs($user);

    deleteJson(subscriptionUrl($system, $expansion))->assertNoContent();

    assertDatabaseMissing('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);

    $membership = Membership::query()
        ->where('user_id', $user->id)
        ->where('system_id', $system->id)
        ->first();

    expect($membership?->config?->selectedModuleId)->toBeNull();
});

test('self-unsubscribe refuses core subscriptions when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    Subscription::factory()->for($user)->for($core)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $core))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['module_id']);

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('self-unsubscribe is refused when stubbed payments are disabled', function (): void {
    Config::set('payments.stubbed', false);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($expansion)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $expansion))->assertForbidden();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $expansion->id]);
});

test('self-unsubscribe returns 404 when the user has no subscription', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $expansion))->assertNotFound();
});

test('self-unsubscribe cannot remove another users subscription', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $other = User::factory()->create();
    $system = System::factory()->create();
    $expansion = Module::factory()->for($system)->create();
    Subscription::factory()->for($other)->for($expansion)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $expansion))->assertNotFound();

    assertDatabaseHas('subscriptions', ['user_id' => $other->id, 'module_id' => $expansion->id]);
});

test('self-unsubscribe route rejects another module of the same system', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $subscribedModule = Module::factory()->for($system)->create();
    $otherModule = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($user)->for($subscribedModule)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $otherModule))->assertNotFound();

    assertDatabaseHas('subscriptions', ['id' => $subscription->id]);
});

test('self-unsubscribe route is scoped to the system', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $foreignModule = Module::factory()->for($otherSystem)->create();
    Subscription::factory()->for($user)->for($foreignModule)->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson(subscriptionUrl($system, $foreignModule))->assertNotFound();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $foreignModule->id]);
});
