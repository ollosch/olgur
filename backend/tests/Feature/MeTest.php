<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

it('returns 401 for unauthenticated users', function (): void {
    getJson('/api/me')->assertUnauthorized();
});

// ── Authenticated ────────────────────────────────────────────────────────────

it('returns the correct JSON structure for an authenticated user', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    $response = getJson('/api/me')->assertSuccessful();

    $response->assertJsonPath('data.id', $user->id);
    $response->assertJsonPath('data.name', $user->name);
    $response->assertJsonPath('data.email', $user->email);
    $response->assertJsonPath('data.super_admin', false);
    $response->assertJsonStructure([
        'data' => [
            'id',
            'name',
            'email',
            'email_verified_at',
            'super_admin',
            'created_at',
            'updated_at',
        ],
    ]);
});

it('returns super_admin as true for a super_admin user', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    getJson('/api/me')
        ->assertSuccessful()
        ->assertJsonPath('data.super_admin', true);
});

it('returns super_admin as false for a regular user', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    getJson('/api/me')
        ->assertSuccessful()
        ->assertJsonPath('data.super_admin', false);
});

it('cannot grant super_admin through profile update', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', [
        'name' => $user->name,
        'email' => $user->email,
        'super_admin' => true,
    ])->assertSuccessful()
        ->assertJsonPath('data.super_admin', false);

    expect($user->fresh()->super_admin)->toBeFalse();
});

// ── /me/memberships ───────────────────────────────────────────────────────────

it('returns 401 for unauthenticated users on memberships endpoint', function (): void {
    getJson('/api/me/memberships')->assertUnauthorized();
});

it('returns only the authenticated user memberships', function (): void {
    $user = User::factory()->create();
    $systemA = System::factory()->create();
    $systemB = System::factory()->create();
    Membership::factory()->for($user)->for($systemA)->create();
    Membership::factory()->for($user)->for($systemB)->create();
    // Another user's memberships should not appear
    Membership::factory()->for($systemA)->count(2)->create();
    actingAs($user);

    $response = getJson('/api/me/memberships')->assertSuccessful();

    expect($response->json('data'))->toHaveCount(2);
});

it('returns empty memberships when user has none', function (): void {
    actingAs(User::factory()->create());

    $response = getJson('/api/me/memberships')->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

it('returns the authenticated user personal membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'sop' => ['hidden_topics' => ['night']],
            'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
            'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
        ],
    ]);
    actingAs($user);

    $response = getJson('/api/me/memberships')->assertSuccessful();

    $response->assertJsonPath('data.0.config', [
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
        'sop' => ['hidden_topics' => ['night']],
        'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
    ]);
});

// ── /me/subscriptions ─────────────────────────────────────────────────────────

it('returns 401 for unauthenticated users on subscriptions endpoint', function (): void {
    getJson('/api/me/subscriptions')->assertUnauthorized();
});

it('returns only the authenticated user subscriptions', function (): void {
    $user = User::factory()->create();
    Subscription::factory()->for($user)->count(3)->create();
    // Another user's subscriptions should not appear
    Subscription::factory()->count(2)->create();
    actingAs($user);

    $response = getJson('/api/me/subscriptions')->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

it('returns empty subscriptions when user has none', function (): void {
    actingAs(User::factory()->create());

    $response = getJson('/api/me/subscriptions')->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

// ── PATCH /me ─────────────────────────────────────────────────────────────────

it('requires auth to update profile', function (): void {
    patchJson('/api/me', ['name' => 'New Name', 'email' => 'new@example.com'])
        ->assertUnauthorized();
});

it('updates the authenticated user profile', function (): void {
    Notification::fake();

    $user = User::factory()->create();
    actingAs($user);

    $response = patchJson('/api/me', [
        'name' => 'Updated Name',
        'email' => 'updated@example.com',
        'current_password' => 'password',
    ])->assertSuccessful();

    $response->assertJsonPath('data.name', 'Updated Name');
    $response->assertJsonPath('data.email', 'updated@example.com');

    expect($user->fresh())
        ->name->toBe('Updated Name')
        ->email->toBe('updated@example.com');
});

it('requires the current password when changing email', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', [
        'name' => $user->name,
        'email' => 'changed@example.com',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['current_password']);

    expect($user->fresh()->email)->toBe($user->email);
});

it('rejects an incorrect current password when changing email', function (): void {
    $user = User::factory()->create();
    $originalVerifiedAt = $user->email_verified_at;
    actingAs($user);

    patchJson('/api/me', [
        'name' => $user->name,
        'email' => 'changed@example.com',
        'current_password' => 'not-the-password',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['current_password']);

    $fresh = $user->fresh();
    expect($fresh->email)->toBe($user->email)
        ->and($fresh->email_verified_at?->equalTo($originalVerifiedAt))->toBeTrue();
});

it('clears verification and resends it when the email changes', function (): void {
    Notification::fake();

    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', [
        'name' => 'Updated Name',
        'email' => 'changed@example.com',
        'current_password' => 'password',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.email', 'changed@example.com')
        ->assertJsonPath('data.email_verified_at', null);

    $user->refresh();
    expect($user->email_verified_at)->toBeNull();
    Notification::assertSentTo($user, VerifyEmail::class);
});

it('preserves email verification on a name-only update', function (): void {
    Notification::fake();

    $user = User::factory()->create();
    $originalVerifiedAt = $user->email_verified_at;
    actingAs($user);

    patchJson('/api/me', [
        'name' => 'Name Only',
        'email' => $user->email,
    ])->assertSuccessful();

    $fresh = $user->fresh();
    expect($fresh->name)->toBe('Name Only')
        ->and($fresh->email_verified_at?->equalTo($originalVerifiedAt))->toBeTrue();
    Notification::assertNothingSent();
});

it('validates name is required on profile update', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', ['name' => '', 'email' => $user->email])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);
});

it('validates email is required on profile update', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', ['name' => $user->name, 'email' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

it('validates email is unique on profile update', function (): void {
    $other = User::factory()->create();
    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', ['name' => $user->name, 'email' => $other->email])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

it('allows updating profile with the same email', function (): void {
    Notification::fake();

    $user = User::factory()->create();
    actingAs($user);

    patchJson('/api/me', ['name' => $user->name, 'email' => $user->email])
        ->assertSuccessful();
});

// ── PATCH /me/memberships/{system} ────────────────────────────────────────────

it('returns 401 for unauthenticated users on update membership config endpoint', function (): void {
    $system = System::factory()->create();

    patchJson('/api/me/memberships/'.$system->id, ['config' => []])
        ->assertUnauthorized();
});

it('member can update their own membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $config = [
        'bookmarks' => [
            ['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1'],
        ],
    ];

    $response = patchJson('/api/me/memberships/'.$system->id, ['config' => $config])
        ->assertSuccessful();

    $response->assertJsonPath('data.id', $membership->id);
    $response->assertJsonPath('data.config.bookmarks', $config['bookmarks']);

    $fresh = $membership->fresh();
    expect($fresh?->config?->bookmarks)->toBe([['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']]);
});

it('rejects non-rule bookmark types on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    foreach (['table', 'unit', 'unknown'] as $type) {
        patchJson('/api/me/memberships/'.$system->id, [
            'config' => [
                'bookmarks' => [
                    ['type' => $type, 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => null],
                ],
            ],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['config.bookmarks.0.type']);
    }
});

it('accepts bookmark mode and display labels on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $bookmarks = [
        ['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'draft', 'label' => 'Draft rule', 'sublabel' => '1.1'],
        ['type' => 'rule', 'id' => 'zyxwvutsrqponmlkjihgfedcba', 'mode' => 'release', 'label' => 'Release rule', 'sublabel' => null],
    ];

    patchJson('/api/me/memberships/'.$system->id, ['config' => ['bookmarks' => $bookmarks]])
        ->assertSuccessful();

    $fresh = $membership->fresh();
    expect($fresh?->config?->bookmarks)->toBe($bookmarks);
});

it('requires bookmark mode, label, and sublabel on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'bookmarks' => [
                ['type' => 'rule', 'id' => 'abc123'],
            ],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'config.bookmarks.0.mode',
            'config.bookmarks.0.label',
            'config.bookmarks.0.sublabel',
        ]);
});

it('rejects unknown bookmark modes on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'bookmarks' => [
                ['type' => 'rule', 'id' => 'abc123', 'mode' => 'invalid', 'label' => 'Rule 1', 'sublabel' => null],
            ],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.bookmarks.0.mode']);
});

it('returns 404 when user has no membership for the system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, ['config' => ['bookmarks' => []]])
        ->assertNotFound();
});

it('requires config field on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);
});

it('member can update SOP hidden topics in membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'sop' => ['hidden_topics' => ['topic-alpha', 'topic-beta']],
        ],
    ])->assertSuccessful();

    $response->assertJsonPath('data.config.sop.hidden_topics', ['topic-alpha', 'topic-beta']);

    $fresh = $membership->fresh();
    expect($fresh?->config?->sop)->toBe(['hidden_topics' => ['topic-alpha', 'topic-beta']]);
});

it('sop hidden topics default to empty array when not set', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['bookmarks' => []],
    ])->assertSuccessful();

    $response->assertJsonPath('data.config.sop.hidden_topics', [])
        ->assertJsonPath('data.config.terrain_chart', [
            'pto' => false,
            'dto' => false,
            'bookmarks' => [],
        ]);
});

it('member can update terrain chart preferences in membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'terrain_chart' => [
                'pto' => true,
                'dto' => true,
                'bookmarks' => ['b-woods', 'g-cave'],
            ],
        ],
    ])->assertSuccessful();

    $response->assertJsonPath('data.config.terrain_chart', [
        'pto' => true,
        'dto' => true,
        'bookmarks' => ['b-woods', 'g-cave'],
    ]);

    $fresh = $membership->fresh();
    expect($fresh?->config?->terrainChart)->toBe([
        'pto' => true,
        'dto' => true,
        'bookmarks' => ['b-woods', 'g-cave'],
    ]);
});

it('updating a partial config merges with existing config fields', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create([
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'sop' => ['hidden_topics' => []],
        ],
    ]);
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['sop' => ['hidden_topics' => ['topic-alpha']]],
    ])->assertSuccessful();

    $fresh = $membership->fresh();
    expect($fresh?->config?->bookmarks)->toBe([['type' => 'rule', 'id' => 'abcdefghijklmnopqrstuvwxyz', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']])
        ->and($fresh?->config?->sop)->toBe(['hidden_topics' => ['topic-alpha']]);
});

it('saving only terrain_chart preserves sop, bookmarks, and selected module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $membership = Membership::factory()->for($user)->for($system)->create([
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'sop' => ['hidden_topics' => ['night']],
            'selected_module_id' => $module->id,
        ],
    ]);
    actingAs($user);

    $response = patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        ],
    ])->assertSuccessful();

    $response->assertJsonPath('data.config', [
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
        'sop' => ['hidden_topics' => ['night']],
        'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        'selected_module_id' => $module->id,
    ]);

    $fresh = $membership->fresh();
    expect($fresh?->config?->bookmarks)->toBe([['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']])
        ->and($fresh?->config?->sop)->toBe(['hidden_topics' => ['night']])
        ->and($fresh?->config?->terrainChart)->toBe([
            'pto' => true,
            'dto' => false,
            'bookmarks' => ['b-woods'],
        ])
        ->and($fresh?->config?->selectedModuleId)->toBe($module->id);
});

it('saving only sop preserves terrain_chart, bookmarks, and selected module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $membership = Membership::factory()->for($user)->for($system)->create([
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'terrain_chart' => ['pto' => true, 'dto' => true, 'bookmarks' => ['b-woods']],
            'selected_module_id' => $module->id,
        ],
    ]);
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'sop' => ['hidden_topics' => ['night']],
        ],
    ])->assertSuccessful();

    $fresh = $membership->fresh();
    expect($fresh?->config?->bookmarks)->toBe([['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']])
        ->and($fresh?->config?->sop)->toBe(['hidden_topics' => ['night']])
        ->and($fresh?->config?->terrainChart)->toBe([
            'pto' => true,
            'dto' => true,
            'bookmarks' => ['b-woods'],
        ])
        ->and($fresh?->config?->selectedModuleId)->toBe($module->id);
});

it('rejects non-string values in sop hidden topics', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'sop' => ['hidden_topics' => [123, 456]],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.sop.hidden_topics.0']);
});

it('rejects invalid sop shapes on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['sop' => 'night'],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.sop']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['sop' => ['hidden_topics' => 'night']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.sop.hidden_topics']);
});

it('rejects invalid terrain_chart shapes on update membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['terrain_chart' => 'invalid'],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.terrain_chart']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['terrain_chart' => ['pto' => 'yes', 'dto' => 'sometimes']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.terrain_chart.pto', 'config.terrain_chart.dto']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['terrain_chart' => ['bookmarks' => 'b-woods']],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.terrain_chart.bookmarks']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['terrain_chart' => ['bookmarks' => ['b-woods', 7]]],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.terrain_chart.bookmarks.1']);
});

it('member can set selected_module_id to a subscribed module in the system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => $module->id],
    ])->assertSuccessful();

    $fresh = $membership->fresh();
    expect($fresh?->config?->selectedModuleId)->toBe($module->id);
});

it('member can clear selected_module_id by passing null', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $membership = Membership::factory()->for($user)->for($system)->create([
        'config' => ['selected_module_id' => $module->id],
    ]);
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => null],
    ])->assertSuccessful();

    $fresh = $membership->fresh();
    expect($fresh?->config?->selectedModuleId)->toBeNull();
});

it('rejects an unsubscribed selected_module_id in membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => $module->id],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.selected_module_id']);

    expect($membership->fresh()?->config?->selectedModuleId)->toBeNull();
});

it('rejects a selected_module_id from another system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    Subscription::factory()->for($user)->for($otherModule)->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => $otherModule->id],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.selected_module_id']);

    expect($membership->fresh()?->config?->selectedModuleId)->toBeNull();
});

it('rejects non-string selected_module_id in membership config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => 123],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.selected_module_id']);
});

it('rejects selected_module_id longer than 26 characters', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => ['selected_module_id' => str_repeat('a', 27)],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.selected_module_id']);
});

it('rejects over-bound membership config arrays', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'bookmarks' => array_fill(0, 501, ['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']),
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.bookmarks']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'sop' => ['hidden_topics' => array_fill(0, 501, 'topic')],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.sop.hidden_topics']);

    patchJson('/api/me/memberships/'.$system->id, [
        'config' => [
            'terrain_chart' => ['bookmarks' => array_fill(0, 501, 'b-woods')],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['config.terrain_chart.bookmarks']);
});
