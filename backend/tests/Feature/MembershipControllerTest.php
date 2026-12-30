<?php

declare(strict_types=1);

use App\Data\MembershipConfig;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $system = System::factory()->create();
    $membership = Membership::factory()->for($system)->create();
    $url = str_replace(['{system}', '{membership}'], [$system->id, $membership->id], $path);

    $this->$method($url)->assertUnauthorized();
})->with([
    'index' => ['getJson',    '/api/systems/{system}/memberships'],
    'store' => ['postJson',   '/api/systems/{system}/memberships'],
    'update' => ['patchJson',  '/api/systems/{system}/memberships/{membership}'],
    'destroy' => ['deleteJson', '/api/systems/{system}/memberships/{membership}'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns memberships to system admins', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    Membership::factory()->for($system)->count(2)->create();
    actingAs($admin);

    $response = getJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3); // admin + 2 others
});

test('index exposes role and user fields without personal membership config', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create([
        'proofreader' => true,
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'sop' => ['hidden_topics' => ['night']],
            'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
            'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
        ],
    ]);
    actingAs($admin);

    $response = getJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful();

    $items = collect($response->json('data'));
    expect($items)->toHaveCount(2);

    $adminItem = $items->firstWhere('user_id', $admin->id);
    $memberItem = $items->firstWhere('user_id', $member->id);

    expect($adminItem)
        ->toMatchArray([
            'system_id' => $system->id,
            'user_name' => $admin->name,
            'user_email' => $admin->email,
            'admin' => true,
            'proofreader' => false,
        ])
        ->not->toHaveKey('config')
        ->and($memberItem)
        ->toMatchArray([
            'system_id' => $system->id,
            'user_name' => $member->name,
            'user_email' => $member->email,
            'admin' => false,
            'proofreader' => true,
        ])
        ->not->toHaveKey('config')
        ->and(array_keys($memberItem))
        ->toEqualCanonicalizing([
            'id',
            'system_id',
            'user_id',
            'user_name',
            'user_email',
            'admin',
            'proofreader',
            'created_at',
            'updated_at',
        ]);
});

test('index eager-loads users without per-member queries', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    Membership::factory()->for($system)->count(5)->create();
    actingAs($admin);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = mb_strtolower($query->sql);
    });

    $response = getJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(6);

    $userQueries = collect($queries)->filter(fn (string $sql): bool => str_contains($sql, 'from "users"')
        || str_contains($sql, 'from `users`')
        || str_contains($sql, 'from users'));

    expect($userQueries)->toHaveCount(1);
});

test('index is forbidden for non-admin members', function (): void {
    $system = System::factory()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create(['admin' => false]);
    actingAs($member);

    getJson('/api/systems/'.$system->id.'/memberships')
        ->assertForbidden();
});

test('index is forbidden for users not in the system', function (): void {
    $system = System::factory()->create();
    actingAs(User::factory()->create());

    getJson('/api/systems/'.$system->id.'/memberships')
        ->assertForbidden();
});

test('index does not return memberships from other systems', function (): void {
    $system = System::factory()->create();
    $other = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    Membership::factory()->for($other)->count(2)->create();
    actingAs($admin);

    $response = getJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(1); // only the admin's own membership
});

test('index returns 404 for unknown system', function (): void {
    actingAs(User::factory()->create());

    getJson('/api/systems/nonexistent/memberships')->assertNotFound();
});

// ── store ────────────────────────────────────────────────────────────────────

test('user cannot join a system themselves', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships')->assertForbidden();
});

test('store rejects config on membership create', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $member = User::factory()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => $member->id,
        'config' => [],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);

    assertDatabaseMissing('memberships', ['user_id' => $member->id, 'system_id' => $system->id]);
});

test('system admin can add another user to the system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $user = User::factory()->create();
    actingAs($admin);

    $response = postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => $user->id,
    ])->assertCreated();

    $response->assertJsonPath('data.user_id', $user->id);
    $response->assertJsonPath('data.user_name', $user->name);
    $response->assertJsonPath('data.user_email', $user->email);
    $response->assertJsonMissingPath('data.config');
    assertDatabaseHas('memberships', ['user_id' => $user->id, 'system_id' => $system->id]);

    $membership = Membership::query()->where('user_id', $user->id)->where('system_id', $system->id)->firstOrFail();
    expect($membership->config->toArray())->toBe(MembershipConfig::fromArray([])->toArray());
});

test('store response redacts personal membership config for existing self-join', function (): void {
    Config::set('payments.stubbed', true);

    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
        ],
    ]);
    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful();

    expect($response->json('data'))
        ->toMatchArray([
            'user_id' => $user->id,
            'user_name' => $user->name,
            'user_email' => $user->email,
        ])
        ->not->toHaveKey('config');
});

test('system admin can add another user as admin', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $user = User::factory()->create();
    actingAs($admin);

    $response = postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => $user->id,
        'admin' => true,
    ])->assertCreated();

    $response->assertJsonPath('data.admin', true);
});

test('self-join is refused when stubbed payments are disabled', function (): void {
    Config::set('payments.stubbed', false);

    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships')->assertForbidden();

    assertDatabaseMissing('memberships', ['user_id' => $user->id, 'system_id' => $system->id]);
});

test('self-join creates a membership and subscribes to core when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $user = User::factory()->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships')
        ->assertCreated()
        ->assertJsonPath('data.user_id', $user->id)
        ->assertJsonPath('data.admin', false);

    assertDatabaseHas('memberships', [
        'user_id' => $user->id,
        'system_id' => $system->id,
        'admin' => false,
    ]);
    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('self-join is idempotent when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $user = User::factory()->create();
    actingAs($user);

    $first = postJson('/api/systems/'.$system->id.'/memberships')->assertCreated();
    $membershipId = $first->json('data.id');

    postJson('/api/systems/'.$system->id.'/memberships')
        ->assertSuccessful()
        ->assertJsonPath('data.id', $membershipId);

    expect(Membership::query()->where('user_id', $user->id)->count())->toBe(1);
    expect(Subscription::query()->where('user_id', $user->id)->where('module_id', $core->id)->count())->toBe(1);
});

test('self-join cannot grant admin when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $system = System::factory()->create();
    $user = User::factory()->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships', [
        'admin' => true,
    ])->assertCreated()->assertJsonPath('data.admin', false);

    assertDatabaseHas('memberships', [
        'user_id' => $user->id,
        'system_id' => $system->id,
        'admin' => false,
    ]);
});

test('admin adding another user still conflicts on duplicates when stubbed payments are enabled', function (): void {
    Config::set('payments.stubbed', true);

    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => $user->id,
    ])->assertConflict();
});

test('store auto-subscribes the new member to the core module', function (): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->core()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $user = User::factory()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships', [
        'user_id' => $user->id,
    ])->assertCreated();

    assertDatabaseHas('subscriptions', ['user_id' => $user->id, 'module_id' => $core->id]);
});

test('regular user cannot add another user to the system', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    $other = User::factory()->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships', ['user_id' => $other->id])
        ->assertForbidden();
});

test('flag-off self re-join is forbidden even when already a member', function (): void {
    Config::set('payments.stubbed', false);

    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    postJson('/api/systems/'.$system->id.'/memberships')
        ->assertForbidden();
});

test('flag-off admin self duplicate still conflicts', function (): void {
    Config::set('payments.stubbed', false);

    $admin = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships')
        ->assertConflict();
});

test('store rejects nonexistent user_id', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships', ['user_id' => 'does-not-exist'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['user_id']);
});

test('store returns 409 when duplicate user_id is provided', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/memberships', ['user_id' => $user->id])
        ->assertConflict();
});

test('store returns 404 for unknown system', function (): void {
    actingAs(User::factory()->superAdmin()->create());

    postJson('/api/systems/nonexistent/memberships')->assertNotFound();
});

// ── update ───────────────────────────────────────────────────────────────────

test('system admin can promote a member to admin', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $membership = Membership::factory()->for($member)->for($system)->create([
        'admin' => false,
        'config' => [
            'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
            'sop' => ['hidden_topics' => ['night']],
            'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
            'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
        ],
    ]);
    actingAs($admin);

    $response = patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['admin' => true, 'config' => []])
        ->assertSuccessful();

    $response->assertJsonPath('data.admin', true);
    $response->assertJsonPath('data.user_id', $member->id);
    $response->assertJsonPath('data.user_name', $member->name);
    $response->assertJsonPath('data.user_email', $member->email);

    expect($response->json('data'))->not->toHaveKey('config');
    assertDatabaseHas('memberships', ['id' => $membership->id, 'admin' => true]);
    expect($membership->fresh()?->config->toArray())->toMatchArray([
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
        'sop' => ['hidden_topics' => ['night']],
        'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        'selected_module_id' => 'abcdefghijklmnopqrstuvwxyz',
    ]);
});

test('system admin can grant and revoke proofreader without changing admin', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $membership = Membership::factory()->for($system)->admin()->create(['proofreader' => false]);
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['proofreader' => true])
        ->assertSuccessful()
        ->assertJsonPath('data.admin', true)
        ->assertJsonPath('data.proofreader', true);
    assertDatabaseHas('memberships', [
        'id' => $membership->id,
        'admin' => true,
        'proofreader' => true,
    ]);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['proofreader' => false])
        ->assertSuccessful()
        ->assertJsonPath('data.admin', true)
        ->assertJsonPath('data.proofreader', false);
    assertDatabaseHas('memberships', [
        'id' => $membership->id,
        'admin' => true,
        'proofreader' => false,
    ]);
});

test('update requires at least one role field', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($system)->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['admin']);
});

test('update rejects non-boolean role values', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($system)->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['proofreader' => 'yes'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['proofreader']);
});

test('system admin cannot update a membership from another system', function (): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $membership = Membership::factory()->for($otherSystem)->create(['admin' => false]);
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['admin' => true])
        ->assertNotFound();

    assertDatabaseHas('memberships', ['id' => $membership->id, 'admin' => false]);
});

test('cross-system membership update is rejected before validation and authorization', function (): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $membership = Membership::factory()->for($otherSystem)->create(['proofreader' => false]);
    actingAs($admin);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, [])
        ->assertNotFound();
    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['proofreader' => 'not-a-boolean'])
        ->assertNotFound();

    assertDatabaseHas('memberships', ['id' => $membership->id, 'proofreader' => false]);
});

test('update is forbidden for non-admin members', function (): void {
    $system = System::factory()->create();
    $member = User::factory()->create();
    Membership::factory()->for($member)->for($system)->create(['admin' => false]);
    $membership = Membership::factory()->for($system)->create();
    actingAs($member);

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['admin' => true, 'config' => []])
        ->assertForbidden();

    patchJson('/api/systems/'.$system->id.'/memberships/'.$membership->id, ['proofreader' => true])
        ->assertForbidden();
});

// ── destroy ───────────────────────────────────────────────────────────────────

test('system admin can remove a member from the system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $membership = Membership::factory()->for($system)->create();
    actingAs($admin);

    deleteJson('/api/systems/'.$system->id.'/memberships/'.$membership->id)
        ->assertNoContent();

    assertDatabaseMissing('memberships', ['id' => $membership->id]);
});

test('user can remove themselves from a system', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/memberships/'.$membership->id)
        ->assertNoContent();

    assertDatabaseMissing('memberships', ['id' => $membership->id]);
});

test('user cannot remove another user from a system', function (): void {
    $system = System::factory()->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    $other = User::factory()->create();
    $otherMembership = Membership::factory()->for($other)->for($system)->create();
    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/memberships/'.$otherMembership->id)
        ->assertForbidden();
});

test('system admin cannot remove a membership from another system', function (): void {
    $system = System::factory()->create();
    $otherSystem = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $membership = Membership::factory()->for($otherSystem)->create();
    actingAs($admin);

    deleteJson('/api/systems/'.$system->id.'/memberships/'.$membership->id)
        ->assertNotFound();

    assertDatabaseHas('memberships', ['id' => $membership->id]);
});

test('destroy returns 404 for unknown membership', function (): void {
    $admin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    actingAs($admin);

    deleteJson('/api/systems/'.$system->id.'/memberships/nonexistent')
        ->assertNotFound();
});

// ── membership removal cascades ──────────────────────────────────────────────

test('deleting a membership deletes the member subscriptions in that system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    $member = User::factory()->create();
    $membership = Membership::factory()->for($member)->for($system)->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($member)->for($module)->create();

    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $otherSubscription = Subscription::factory()->for($member)->for($otherModule)->create();

    actingAs($admin);

    deleteJson('/api/systems/'.$system->id.'/memberships/'.$membership->id)
        ->assertNoContent();

    assertDatabaseMissing('memberships', ['id' => $membership->id]);
    assertDatabaseMissing('subscriptions', ['user_id' => $member->id, 'module_id' => $module->id]);
    assertDatabaseHas('subscriptions', ['id' => $otherSubscription->id]);
});
