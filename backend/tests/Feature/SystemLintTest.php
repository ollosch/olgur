<?php

declare(strict_types=1);

use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;

function lintUrl(System $system): string
{
    return '/api/systems/'.$system->id.'/lint';
}

// ── happy path ────────────────────────────────────────────────────────────────

test('lint returns an empty list for a clean system', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'See {{L:1.2}}.']);
    Rule::factory()->for($core)->create(['number' => '1.2', 'content' => 'See {{L:1.1}}.', 'sort_order' => 1]);
    IndexEntry::factory()->for($core)->create(['term' => 'Alpha', 'relations' => ['rule_refs' => ['1.1']]]);

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJson(['data' => []]);
});

test('lint reports dangling rule tokens and index rule refs', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'See {{L:9.9}} and {{L:missing:1.1}}.']);
    IndexEntry::factory()->for($core)->create(['term' => 'Alpha', 'relations' => ['rule_refs' => ['8.8']]]);

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJsonCount(3, 'data')
        ->assertJsonPath('data.0.module', 'core')
        ->assertJsonPath('data.0.location', '1.1')
        ->assertJsonPath('data.0.kind', 'rule')
        ->assertJsonPath('data.0.reference', '{{L:9.9}}')
        ->assertJsonPath('data.0.reason', 'unknown_number')
        ->assertJsonPath('data.1.reason', 'unknown_slug')
        ->assertJsonPath('data.2.kind', 'index')
        ->assertJsonPath('data.2.location', 'Alpha')
        ->assertJsonPath('data.2.reason', 'unknown_number');
});

test('lint resolves bare tokens system-wide when rule numbers are global', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'Core.']);
    Rule::factory()->for($expansion)->create(['number' => '2.1', 'content' => 'See {{L:1.1}}.']);

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJson(['data' => []]);
});

test('lint returns 404 for a missing system', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();

    actingAs($user);

    getJson(lintUrl($system))->assertSuccessful();

    $system->delete();

    getJson(lintUrl($system))->assertNotFound();
});

// ── authorization ────────────────────────────────────────────────────────────

test('regular user cannot lint a system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['slug' => 'core']);

    actingAs($user);

    getJson(lintUrl($system))->assertForbidden();
});

test('module subscriber cannot lint a system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create(['slug' => 'core']);
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson(lintUrl($system))->assertForbidden();
});

test('module editor can lint a system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create(['slug' => 'core']);
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJson(['data' => []]);
});

test('system admin can lint a system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['slug' => 'core']);
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJson(['data' => []]);
});

test('super admin can lint a system', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['slug' => 'core']);

    actingAs($user);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJson(['data' => []]);
});

// ── module visibility scope ──────────────────────────────────────────────────

test('module editor only sees broken references from modules they can view', function (): void {
    $editor = User::factory()->create();
    $system = System::factory()->create();
    $visible = Module::factory()->for($system)->create(['slug' => 'alpha', 'is_core' => true]);
    $hidden = Module::factory()->for($system)->create(['slug' => 'hidden']);
    Subscription::factory()->for($editor)->for($visible)->editor()->create();

    Rule::factory()->for($visible)->create(['number' => '1.1', 'content' => 'See {{L:9.9}}.']);
    Rule::factory()->for($hidden)->create(['number' => '2.1', 'content' => 'See {{L:8.8}}.']);
    IndexEntry::factory()->for($hidden)->create(['term' => 'Secret', 'relations' => ['rule_refs' => ['7.7']]]);

    actingAs($editor);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.module', 'alpha')
        ->assertJsonPath('data.0.location', '1.1')
        ->assertJsonPath('data.0.reference', '{{L:9.9}}');
});

test('system admin sees broken references from every module', function (): void {
    $admin = User::factory()->create();
    $system = System::factory()->create();
    $alpha = Module::factory()->for($system)->create(['slug' => 'alpha', 'is_core' => true]);
    $hidden = Module::factory()->for($system)->create(['slug' => 'hidden']);
    Membership::factory()->for($admin)->for($system)->admin()->create();

    Rule::factory()->for($alpha)->create(['number' => '1.1', 'content' => 'See {{L:9.9}}.']);
    Rule::factory()->for($hidden)->create(['number' => '2.1', 'content' => 'See {{L:8.8}}.']);

    actingAs($admin);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonFragment(['module' => 'alpha', 'location' => '1.1'])
        ->assertJsonFragment(['module' => 'hidden', 'location' => '2.1']);
});

test('super admin sees broken references from every module', function (): void {
    $superAdmin = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $alpha = Module::factory()->for($system)->create(['slug' => 'alpha', 'is_core' => true]);
    $hidden = Module::factory()->for($system)->create(['slug' => 'hidden']);

    Rule::factory()->for($alpha)->create(['number' => '1.1', 'content' => 'See {{L:9.9}}.']);
    Rule::factory()->for($hidden)->create(['number' => '2.1', 'content' => 'See {{L:8.8}}.']);

    actingAs($superAdmin);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJsonCount(2, 'data')
        ->assertJsonFragment(['module' => 'alpha', 'location' => '1.1'])
        ->assertJsonFragment(['module' => 'hidden', 'location' => '2.1']);
});

test('editor resolves references into hidden modules without reporting hidden content', function (): void {
    $editor = User::factory()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $visible = Module::factory()->for($system)->create(['slug' => 'alpha', 'is_core' => true]);
    $hidden = Module::factory()->for($system)->create(['slug' => 'hidden']);
    Subscription::factory()->for($editor)->for($visible)->editor()->create();

    Rule::factory()->for($hidden)->create(['number' => '2.1', 'content' => 'See {{L:8.8}}.']);
    Rule::factory()->for($visible)->create(['number' => '1.1', 'content' => 'See {{L:2.1}} and {{L:hidden:2.1}}.']);
    IndexEntry::factory()->for($hidden)->create(['term' => 'Secret', 'relations' => ['rule_refs' => ['7.7']]]);

    actingAs($editor);

    getJson(lintUrl($system))
        ->assertSuccessful()
        ->assertJsonCount(0, 'data');
});

test('editor lint authorization and module scope use a constant number of queries', function (): void {
    $editor = User::factory()->create();
    $system = System::factory()->create();
    $modules = collect(range(1, 4))
        ->map(fn (int $sortOrder): Module => Module::factory()
            ->for($system)
            ->create(['sort_order' => $sortOrder]));
    Subscription::factory()->for($editor)->for($modules->last())->editor()->create();

    actingAs($editor);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = mb_strtolower($query->sql);
    });

    getJson(lintUrl($system))->assertSuccessful();

    $subscriptionQueries = collect($queries)->filter(
        fn (string $sql): bool => str_contains($sql, 'subscriptions'),
    );

    expect($subscriptionQueries->count())->toBeLessThanOrEqual(2);
});

test('lint outcome and query count stay flat as modules grow', function (string $role): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->create([
        'slug' => 'core',
        'is_core' => true,
        'sort_order' => 1,
    ]);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'See {{L:9.9}}.']);

    $user = User::factory()->create();

    if ($role === 'admin') {
        Membership::factory()->for($user)->for($system)->admin()->create();
    } else {
        $subscription = Subscription::factory()->for($user)->for($core);

        if ($role === 'editor') {
            $subscription->editor()->create();
        } else {
            $subscription->create();
        }
    }

    actingAs($user);

    getJson(lintUrl($system));

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
            $queries[] = $query->sql;
        }
    });

    $smallResponse = getJson(lintUrl($system));
    $smallCount = count($queries);
    $smallStatus = $smallResponse->status();
    $smallMessage = $smallResponse->json('message');

    foreach (range(2, 5) as $sortOrder) {
        $extra = Module::factory()->for($system)->create([
            'slug' => 'extra-'.$sortOrder,
            'sort_order' => $sortOrder,
        ]);
        Rule::factory()->for($extra)->create([
            'number' => $sortOrder.'.1',
            'content' => 'Clean.',
        ]);
    }

    $queries = [];
    $largeResponse = getJson(lintUrl($system));
    $largeCount = count($queries);

    expect($largeResponse->status())->toBe($smallStatus)
        ->and($largeResponse->json('message'))->toBe($smallMessage)
        ->and($largeCount)->toBe($smallCount);

    if ($role === 'non-editor') {
        expect($smallStatus)->toBe(403);
    } else {
        expect($smallStatus)->toBe(200)
            ->and($largeResponse->json('data'))->toBe($smallResponse->json('data'))
            ->and($smallResponse->json('data'))->toHaveCount(1);
    }
})->with(['admin', 'editor', 'non-editor']);
