<?php

declare(strict_types=1);

use App\Http\Requests\StoreProofreadRequest;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/**
 * Create a proofreader member subscribed to the given module.
 */
function proofreaderFor(System $system, Module $module): User
{
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->proofreader()->create();
    Subscription::factory()->for($user)->for($module)->create();

    return $user;
}

// ── index ────────────────────────────────────────────────────────────────────

test('index returns the threshold and an empty proofread map', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.threshold', 3)
        ->assertJsonPath('data.proofreads', []);
});

test('index returns a custom proofread threshold', function (): void {
    $system = System::factory()->create(['config' => ['proofread_threshold' => 5]]);
    $module = Module::factory()->for($system)->create();
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.threshold', 5);
});

test('index aggregates counts and flags the current user', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $ruleA = Rule::factory()->for($module)->create();
    $ruleB = Rule::factory()->for($module)->create();
    $me = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    Proofread::query()->create([
        'user_id' => $me->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $ruleA->id,
    ]);
    Proofread::query()->create([
        'user_id' => $other->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $ruleA->id,
    ]);
    Proofread::query()->create([
        'user_id' => $other->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $ruleB->id,
    ]);

    actingAs($me);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$ruleA->id.'.count', 2)
        ->assertJsonPath('data.proofreads.rule:'.$ruleA->id.'.me', true)
        ->assertJsonPath('data.proofreads.rule:'.$ruleB->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$ruleB->id.'.me', false);
});

test('index excludes proofreads from modules the caller cannot view', function (string $role): void {
    $system = System::factory()->create();
    $viewedModule = Module::factory()->for($system)->create();
    $hiddenModule = Module::factory()->for($system)->create();
    $viewedRule = Rule::factory()->for($viewedModule)->create();
    $hiddenRule = Rule::factory()->for($hiddenModule)->create();
    $user = User::factory()->create();
    Membership::factory()->for($user)->for($system)->create([
        'proofreader' => $role === 'proofreader',
    ]);
    Subscription::factory()->for($user)->for($viewedModule)->create([
        'editor' => $role === 'editor',
    ]);
    $other = proofreaderFor($system, $hiddenModule);

    foreach ([[$viewedRule, 'rule'], [$hiddenRule, 'rule']] as [$entity, $type]) {
        Proofread::query()->create([
            'user_id' => $other->id,
            'system_id' => $system->id,
            'entity_type' => $type,
            'entity_id' => $entity->id,
        ]);
    }

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$viewedRule->id.'.count', 1)
        ->assertJsonMissingPath('data.proofreads.rule:'.$hiddenRule->id);
})->with(['proofreader', 'editor']);

test('index shows proofreads from every system module to admins and super admins', function (string $role): void {
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $ruleA = Rule::factory()->for($moduleA)->create();
    $ruleB = Rule::factory()->for($moduleB)->create();
    $other = proofreaderFor($system, $moduleA);

    foreach ([$ruleA, $ruleB] as $rule) {
        Proofread::query()->create([
            'user_id' => $other->id,
            'system_id' => $system->id,
            'entity_type' => 'rule',
            'entity_id' => $rule->id,
        ]);
    }

    if ($role === 'super admin') {
        actingAs(User::factory()->superAdmin()->create());
    } else {
        $admin = User::factory()->create();
        Membership::factory()->for($admin)->for($system)->admin()->create();
        actingAs($admin);
    }

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$ruleA->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$ruleB->id.'.count', 1);
})->with(['admin', 'super admin']);

test('index groups proofreads by entity type and entity id', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $entry = Model::unguarded(
        fn (): IndexEntry => IndexEntry::factory()->for($module)->create(['id' => $rule->id]),
    );
    $me = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    foreach ([
        [$me->id, 'rule'],
        [$other->id, 'rule'],
        [$other->id, 'index_entry'],
    ] as [$userId, $type]) {
        Proofread::query()->create([
            'user_id' => $userId,
            'system_id' => $system->id,
            'entity_type' => $type,
            'entity_id' => $rule->id,
        ]);
    }

    actingAs($me);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 2)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true)
        ->assertJsonPath('data.proofreads.index_entry:'.$entry->id.'.count', 1)
        ->assertJsonPath('data.proofreads.index_entry:'.$entry->id.'.me', false);
});

test('index includes proofreads for game data in viewable modules', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $datum = GameDatum::factory()->for($module)->create();
    $proofreader = proofreaderFor($system, $module);

    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'game_datum',
        'entity_id' => $datum->id,
    ]);

    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.game_datum:'.$datum->id.'.count', 1)
        ->assertJsonPath('data.proofreads.game_datum:'.$datum->id.'.me', true);
});

test('index returns an empty status map for a proofreader without a subscription', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $other = proofreaderFor($system, $module);
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();

    Proofread::query()->create([
        'user_id' => $other->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads', []);
});

test('index ignores proofreads whose entity no longer exists', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $proofreader = proofreaderFor($system, $module);

    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => Str::ulid(),
    ]);

    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads', []);
});

test('index resolves entity modules in bulk rather than per proofread row', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $user = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    foreach (array_merge(
        Rule::factory()->for($module)->count(3)->create()->all(),
        IndexEntry::factory()->for($module)->count(2)->create()->all(),
    ) as $entity) {
        $type = $entity instanceof IndexEntry ? 'index_entry' : 'rule';

        foreach ([$user, $other] as $reader) {
            Proofread::query()->create([
                'user_id' => $reader->id,
                'system_id' => $system->id,
                'entity_type' => $type,
                'entity_id' => $entity->id,
            ]);
        }
    }

    actingAs($user);

    $queries = [];

    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = mb_strtolower($query->sql);
    });

    getJson('/api/systems/'.$system->id.'/proofreads')->assertOk();

    $rulesQueries = collect($queries)->filter(
        fn (string $sql): bool => str_contains($sql, 'from "rules"') || str_contains($sql, 'from `rules`') || str_contains($sql, 'from rules'),
    );
    $indexQueries = collect($queries)->filter(
        fn (string $sql): bool => str_contains($sql, 'from "index_entries"')
            || str_contains($sql, 'from `index_entries`')
            || str_contains($sql, 'from index_entries'),
    );

    expect($rulesQueries)->toHaveCount(1)
        ->and($indexQueries)->toHaveCount(1);
});

test('index aggregates distinct proofreader counts and me in SQL', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $sharedRule = Rule::factory()->for($module)->create();
    $otherRule = Rule::factory()->for($module)->create();
    $me = proofreaderFor($system, $module);
    $otherA = proofreaderFor($system, $module);
    $otherB = proofreaderFor($system, $module);

    foreach ([
        [$me, $sharedRule],
        [$otherA, $sharedRule],
        [$otherB, $sharedRule],
        [$otherA, $otherRule],
        [$otherB, $otherRule],
    ] as [$reader, $rule]) {
        Proofread::query()->create([
            'user_id' => $reader->id,
            'system_id' => $system->id,
            'entity_type' => 'rule',
            'entity_id' => $rule->id,
        ]);
    }

    actingAs($me);

    $proofreadQueries = [];
    DB::listen(function (QueryExecuted $query) use (&$proofreadQueries): void {
        if (str_contains(mb_strtolower($query->sql), 'proofreads')) {
            $proofreadQueries[] = $query;
        }
    });

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$sharedRule->id.'.count', 3)
        ->assertJsonPath('data.proofreads.rule:'.$sharedRule->id.'.me', true)
        ->assertJsonPath('data.proofreads.rule:'.$otherRule->id.'.count', 2)
        ->assertJsonPath('data.proofreads.rule:'.$otherRule->id.'.me', false);

    expect($proofreadQueries)->toHaveCount(1)
        ->and(mb_strtolower($proofreadQueries[0]->sql))
        ->toContain('group by')
        ->toContain('count(distinct')
        ->and($proofreadQueries[0]->bindings)
        ->toContain($me->id);
});

test('index reports a proofread repeated by the same user once', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $me = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    actingAs($me);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);

    actingAs($other);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', false);
});

test('index query count stays flat as proofread rows and users grow', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $me = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    foreach ([$me, $other] as $reader) {
        Proofread::query()->create([
            'user_id' => $reader->id,
            'system_id' => $system->id,
            'entity_type' => 'rule',
            'entity_id' => $rule->id,
        ]);
    }

    actingAs($me);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
            $queries[] = $query->sql;
        }
    });

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 2)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);
    $smallCount = count($queries);

    $extraReaders = User::factory()->count(3)->create()
        ->map(function (User $reader) use ($system, $module): User {
            Membership::factory()->for($reader)->for($system)->proofreader()->create();
            Subscription::factory()->for($reader)->for($module)->create();

            return $reader;
        });
    $extraRules = Rule::factory()->for($module)->count(4)->create();

    foreach ($extraRules as $extraRule) {
        foreach ($extraReaders as $reader) {
            Proofread::query()->create([
                'user_id' => $reader->id,
                'system_id' => $system->id,
                'entity_type' => 'rule',
                'entity_id' => $extraRule->id,
            ]);
        }
    }

    $queries = [];

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$extraRules->first()->id.'.count', 3)
        ->assertJsonPath('data.proofreads.rule:'.$extraRules->first()->id.'.me', false);
    $largeCount = count($queries);

    expect($largeCount)->toBe($smallCount);
});

test('index is forbidden for subscribers who are not proofreaders', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create();
    actingAs($subscriber);

    getJson('/api/systems/'.$system->id.'/proofreads')->assertForbidden();
});

test('index returns 404 for unknown system', function (): void {
    actingAs(User::factory()->superAdmin()->create());

    getJson('/api/systems/nonexistent/proofreads')->assertNotFound();
});

// ── store ────────────────────────────────────────────────────────────────────

test('a proofreader can proofread a rule', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);

    assertDatabaseHas('proofreads', [
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
});

test('proofreading is idempotent', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1);

    expect(Proofread::query()->where('entity_id', $rule->id)->count())->toBe(1);
});

test('a module editor can proofread their module', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($module)->editor()->create();
    actingAs($editor);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);
});

test('a super admin can proofread without a membership', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    actingAs(User::factory()->superAdmin()->create());

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();
});

test('store is forbidden for subscribers who are not proofreaders', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create();
    actingAs($subscriber);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertForbidden();
});

test('store rejects an invalid entity type', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'bogus',
        'entity_id' => $rule->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_type']);
});

test('store rejects an unknown entity id', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => Str::ulid(),
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

test('store rejects an entity outside the system', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $foreignRule = Rule::factory()->for($otherModule)->create();
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $foreignRule->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

test('store is forbidden for a proofreader who cannot view the entity module', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertForbidden();
});

test('store rejects non-string proofread target values', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => ['not-a-string'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

test('store returns 404 for unknown system', function (): void {
    actingAs(User::factory()->superAdmin()->create());

    postJson('/api/systems/nonexistent/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => Str::ulid(),
    ])->assertNotFound();
});

// ── destroy ──────────────────────────────────────────────────────────────────

test('a proofreader can remove their own proofread', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = proofreaderFor($system, $module);
    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
    actingAs($proofreader);

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertNoContent();

    assertDatabaseMissing('proofreads', [
        'user_id' => $proofreader->id,
        'entity_id' => $rule->id,
    ]);
});

test('destroy returns 404 when the user has no proofread for the entity', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    actingAs(proofreaderFor($system, $module));

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertNotFound();
});

test('destroy is forbidden for a proofreader who cannot view the entity module', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
    actingAs($proofreader);

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertForbidden();
});

test('destroy validates the route entity type', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    actingAs(proofreaderFor($system, $module));

    deleteJson('/api/systems/'.$system->id.'/proofreads/bogus/'.$rule->id)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_type']);
});

test('destroy returns 404 for unknown system', function (): void {
    actingAs(User::factory()->superAdmin()->create());

    deleteJson('/api/systems/nonexistent/proofreads/rule/'.Str::ulid())
        ->assertNotFound();
});

// ── resolvedEntity guard ─────────────────────────────────────────────────────

test('resolvedEntity throws when the entity does not exist', function (): void {
    $request = StoreProofreadRequest::create('/api/systems/x/proofreads', 'POST', [
        'entity_type' => 'rule',
        'entity_id' => Str::ulid(),
    ]);

    expect(fn (): Rule|IndexEntry|GameDatum => $request->resolvedEntity())
        ->toThrow(NotFoundHttpException::class);
});

test('resolvedEntity returns the resolved entity', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $request = StoreProofreadRequest::create('/api/systems/x/proofreads', 'POST', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    expect($request->resolvedEntity()->id)->toBe($rule->id);
});
