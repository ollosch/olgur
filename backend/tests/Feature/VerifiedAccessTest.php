<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Facades\Notification;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

test('unverified users are forbidden from protected system and content routes', function (): void {
    $user = User::factory()->unverified()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    actingAs($user);

    getJson('/api/systems')->assertForbidden();
    getJson('/api/systems/discoverable')->assertForbidden();
    getJson('/api/systems/'.$system->id.'/manifest')->assertForbidden();
    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')->assertForbidden();
    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')->assertForbidden();
    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/game-data')->assertForbidden();
});

test('verified users can access protected system and content routes', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    actingAs($user);

    getJson('/api/systems')->assertSuccessful();
    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')->assertSuccessful();
});

test('unverified users can still manage their account and request verification', function (): void {
    Notification::fake();

    $user = User::factory()->unverified()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    getJson('/api/me')->assertSuccessful()->assertJsonPath('data.id', $user->id);
    getJson('/api/me/memberships')->assertSuccessful();
    getJson('/api/me/subscriptions')->assertSuccessful();

    patchJson('/api/me', ['name' => 'Still Allowed', 'email' => $user->email])->assertSuccessful();
    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['bookmarks' => []],
    ])->assertSuccessful();
    postJson('/api/email/verification-notification')
        ->assertSuccessful()
        ->assertJson(['status' => 'Verification link sent']);

    expect($membership->fresh())->not->toBeNull();
});

test('guests still receive a 401 JSON response on protected routes', function (): void {
    getJson('/api/systems')
        ->assertUnauthorized()
        ->assertJson(['message' => 'Unauthenticated.']);
});
