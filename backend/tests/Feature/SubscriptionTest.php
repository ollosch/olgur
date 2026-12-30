<?php

declare(strict_types=1);

use App\Actions\SubscribeToModule;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

test('a user can only subscribe to a module once', function (): void {
    $user = User::factory()->create();
    $module = Module::factory()->create();
    Subscription::factory()->for($user)->for($module)->create();

    expect(fn () => Subscription::factory()->for($user)->for($module)->create())
        ->toThrow(QueryException::class);
});

test('deleting a user cascades to their subscriptions', function (): void {
    $user = User::factory()->create();
    $subscription = Subscription::factory()->for($user)->create();

    $user->delete();

    expect(Subscription::query()->find($subscription->id))->toBeNull();
});

test('deleting a module cascades to its subscriptions', function (): void {
    $module = Module::factory()->create();
    $subscription = Subscription::factory()->for($module)->create();

    $module->delete();

    expect(Subscription::query()->find($subscription->id))->toBeNull();
});

// ── SubscribeToModule ─────────────────────────────────────────────────────────

test('subscribe to module persists editor on newly created requested module subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $subscription = resolve(SubscribeToModule::class)->execute($user, $module, true);

    expect($subscription->fresh()?->editor)->toBeTrue();
});

test('subscribe to module keeps auto-subscribed core non-editor', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $expansion = Module::factory()->for($system)->create();

    resolve(SubscribeToModule::class)->execute($user, $expansion, true);

    $coreSubscription = Subscription::query()
        ->where('user_id', $user->id)
        ->where('module_id', $core->id)
        ->firstOrFail();
    $expansionSubscription = Subscription::query()
        ->where('user_id', $user->id)
        ->where('module_id', $expansion->id)
        ->firstOrFail();

    expect($coreSubscription->editor)->toBeFalse()
        ->and($expansionSubscription->editor)->toBeTrue();
});

test('subscribe to module preserves an existing subscription editor flag', function (): void {
    $user = User::factory()->create();
    $module = Module::factory()->create();
    $existing = Subscription::factory()->for($user)->for($module)->create(['editor' => false]);

    $subscription = resolve(SubscribeToModule::class)->execute($user, $module, true);

    expect($subscription->id)->toBe($existing->id)
        ->and($subscription->fresh()?->editor)->toBeFalse();
});

// ── Subscription::isSubscriber ──────────────────────────────────────────────────────

test('isSubscriber returns true when user has a subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscription = Subscription::factory()->for($user)->for($module)->create();

    expect($subscription->isSubscriber($user))->toBeTrue();
});
