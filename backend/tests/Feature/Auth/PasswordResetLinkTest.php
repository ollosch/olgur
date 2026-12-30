<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Notification;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;

test('a guest can request a password reset link', function (): void {
    Notification::fake();

    $user = User::factory()->create();

    postJson('/api/forgot-password', ['email' => $user->email])
        ->assertOk()
        ->assertJson(['status' => __('passwords.sent')]);

    Notification::assertSentTo($user, ResetPassword::class);
});

test('no error is returned for an unknown email address', function (): void {
    Notification::fake();

    postJson('/api/forgot-password', ['email' => 'nobody@example.com'])
        ->assertOk()
        ->assertJson(['status' => __('passwords.sent')]);

    Notification::assertNothingSent();
});

test('forgot password requests are throttled per email and IP', function (): void {
    Notification::fake();

    foreach (range(1, 3) as $attempt) {
        postJson('/api/forgot-password', ['email' => 'nobody@example.com'])
            ->assertOk();
    }

    postJson('/api/forgot-password', ['email' => 'nobody@example.com'])
        ->assertStatus(429);

    postJson('/api/forgot-password', ['email' => 'other@example.com'])
        ->assertOk();
});

test('forgot password validates the email field', function (array $payload): void {
    postJson('/api/forgot-password', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('email');
})->with([
    'email is required' => [[]],
    'email must be valid' => [['email' => 'not-an-email']],
]);

test('an authenticated user cannot request a password reset link', function (): void {
    actingAs(User::factory()->create())
        ->postJson('/api/forgot-password', ['email' => 'jane@example.com'])
        ->assertForbidden();
});
