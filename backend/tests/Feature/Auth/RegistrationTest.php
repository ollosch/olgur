<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Contracts\Session\Session;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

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

test('registration regenerates the session id', function (): void {
    $previousId = Str::random(40);

    $this->withCredentials()
        ->withCookie((string) config('session.cookie'), $previousId)
        ->postJson('/api/register', [
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
        ])
        ->assertNoContent();

    expect(resolve(Session::class)->getId())->not->toBe($previousId);
});

test('registration fires the Registered event', function (): void {
    Event::fake();

    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ]);

    Event::assertDispatched(Registered::class);
});

test('name is required to register', function (): void {
    postJson('/api/register', [
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('name');
});

test('email is required to register', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('email');
});

test('email must be a valid email address', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'not-an-email',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('email');
});

test('email must be lowercase', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'Jane@Example.COM',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('email');
});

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

test('password is required to register', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('password');
});

test('password must be confirmed', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'password',
        'password_confirmation' => 'different',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('password');
});

test('password must be at least 8 characters', function (): void {
    postJson('/api/register', [
        'name' => 'Jane Doe',
        'email' => 'jane@example.com',
        'password' => 'short',
        'password_confirmation' => 'short',
    ])->assertUnprocessable()->assertJsonValidationErrors('password');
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
        ->assertForbidden()
        ->assertJson(['message' => 'Already authenticated.']);
});
