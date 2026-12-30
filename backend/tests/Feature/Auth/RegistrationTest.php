<?php

declare(strict_types=1);

use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertAuthenticated;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\postJson;

beforeEach(function (): void {
    config()->set('app.registration_enabled', true);
});

test('registration is unavailable when disabled', function (): void {
    config()->set('app.registration_enabled', false);

    postJson('/api/register')->assertNotFound();
});

test('a guest can register with valid data', function (): void {
    $response = postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ]);

    $response->assertNoContent();

    assertDatabaseHas(User::class, [
        'email' => 'jane@example.com',
    ]);

    assertAuthenticated();
});

test('registration validates input', function (array $payload, string $field): void {
    postJson('/api/register', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with([
    'name is required' => [[
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ], 'name'],
    'email is required' => [[
        'name' => 'Jane Doe',
        'password' => 'password',
        'password_confirmation' => 'password',
    ], 'email'],
    'email must be valid' => [[
        'name' => 'Jane Doe',
        'email' => 'not-an-email',
        'password' => 'password',
        'password_confirmation' => 'password',
    ], 'email'],
    'email must be lowercase' => [[
        'name' => 'Jane Doe',
        'email' => 'Jane@Example.COM',
        'password' => 'password',
        'password_confirmation' => 'password',
    ], 'email'],
    'password is required' => [[
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
    ], 'password'],
    'password must be confirmed' => [[
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'different',
    ], 'password'],
    'password must be at least 8 characters' => [[
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'short',
        'password_confirmation' => 'short',
    ], 'password'],
]);

test('email must be unique', function (): void {
    User::factory()->create(['email' => 'jane@example.com']);

    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('email');
});

test('registration requests are rate limited', function (): void {
    foreach (range(1, 6) as $attempt) {
        postJson('/api/register', [])
            ->assertUnprocessable();
    }

    postJson('/api/register', [])
        ->assertStatus(429);
});

test('an authenticated user cannot register', function (): void {
    actingAs(User::factory()->create())
        ->postJson('/api/register', [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])
        ->assertForbidden();
});
