<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Tests\Support\ModelFixtures;

use function Pest\Laravel\actingAs;

test('mass assignment cannot grant super_admin through fill or update', function (): void {
    $user = User::factory()->create();

    $user->fill(['super_admin' => true]);
    $user->save();

    expect($user->fresh()->super_admin)->toBeFalse();

    $user->update(['super_admin' => true]);

    expect($user->fresh()->super_admin)->toBeFalse();
});

test('super_admin bypasses all gate checks', function (): void {
    $superAdmin = ModelFixtures::superAdmin();

    actingAs($superAdmin);

    expect(Gate::allows('any-arbitrary-ability'))->toBeTrue();
});

test('regular user does not bypass gate checks', function (): void {
    $user = User::factory()->create();

    actingAs($user);

    expect(Gate::allows('any-arbitrary-ability'))->toBeFalse();
});
