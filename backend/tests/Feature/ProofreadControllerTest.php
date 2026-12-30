<?php

declare(strict_types=1);

use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Proofread;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;
use Tests\Support\ModelFixtures;
use Tests\Support\ProofreadFixtures;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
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
    [$system, $module] = ModelFixtures::systemWithModule();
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
    [$system, $module] = ModelFixtures::systemWithModule();
    $ruleA = Rule::factory()->for($module)->create();
    $ruleB = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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
    ProofreadFixtures::release($viewedModule);
    ProofreadFixtures::release($hiddenModule);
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

test('index includes marks from a subscribed module for an editor of another module', function (): void {
    $system = System::factory()->create();
    $editedModule = Module::factory()->for($system)->create();
    $subscribedModule = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($subscribedModule)->create();
    ProofreadFixtures::release($subscribedModule);
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($editedModule)->editor()->create();
    Subscription::factory()->for($editor)->for($subscribedModule)->create();
    $other = proofreaderFor($system, $subscribedModule);

    Proofread::query()->create([
        'user_id' => $other->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    actingAs($editor);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1);
});

test('index shows proofreads from every system module to admins and super admins', function (string $role): void {
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $ruleA = Rule::factory()->for($moduleA)->create();
    $ruleB = Rule::factory()->for($moduleB)->create();
    ProofreadFixtures::release($moduleA);
    ProofreadFixtures::release($moduleB);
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
        actingAs(ModelFixtures::superAdmin());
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
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    $entry = Model::unguarded(
        fn (): IndexEntry => IndexEntry::factory()->for($module)->create(['id' => $rule->id]),
    );
    ProofreadFixtures::release($module);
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

test('index includes proofreads for proofreadable game data in viewable modules', function (GameDataType $type): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => $type,
        'slug' => 'datum-'.$type->value,
    ]);
    ProofreadFixtures::release($module);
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
})->with([
    GameDataType::Table,
    GameDataType::Vehicle,
    GameDataType::Ordnance,
]);

test('index excludes marks for child index entries and draft-only targets', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Root']);
    $child = IndexEntry::factory()->for($module)->create([
        'term' => 'Child',
        'parent_id' => $root->id,
    ]);
    $sop = GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'sop']);
    $formation = GameDatum::factory()->for($module)->create([
        'type' => GameDataType::Formation,
        'slug' => 'formation',
    ]);
    ProofreadFixtures::release($module);
    $draftOnly = Rule::factory()->for($module)->create();
    $proofreader = proofreaderFor($system, $module);

    foreach ([
        ['index_entry', $root->id],
        ['index_entry', $child->id],
        ['rule', $draftOnly->id],
        ['game_datum', $sop->id],
        ['game_datum', $formation->id],
    ] as [$type, $id]) {
        Proofread::query()->create([
            'user_id' => $proofreader->id,
            'system_id' => $system->id,
            'entity_type' => $type,
            'entity_id' => $id,
        ]);
    }

    actingAs($proofreader);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.index_entry:'.$root->id.'.count', 1)
        ->assertJsonMissingPath('data.proofreads.index_entry:'.$child->id)
        ->assertJsonMissingPath('data.proofreads.rule:'.$draftOnly->id)
        ->assertJsonMissingPath('data.proofreads.game_datum:'.$sop->id)
        ->assertJsonMissingPath('data.proofreads.game_datum:'.$formation->id);
});

test('index returns an empty status map for a proofreader without a subscription', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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
    [$system, $module] = ModelFixtures::systemWithModule();
    Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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

test('index reports a proofread repeated by the same user once', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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

test('index is forbidden for subscribers who are not proofreaders', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create();
    actingAs($subscriber);

    getJson('/api/systems/'.$system->id.'/proofreads')->assertForbidden();
});

test('index returns 404 for unknown system', function (): void {
    actingAs(ModelFixtures::superAdmin());

    getJson('/api/systems/nonexistent/proofreads')->assertNotFound();
});

// ── store ────────────────────────────────────────────────────────────────────

test('a proofreader can proofread a released rule', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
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

test('a system admin can proofread without a subscription', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1);
});

test('a super admin can proofread without a membership', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    actingAs(ModelFixtures::superAdmin());

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();
});

test('an editor of another module is forbidden from proofreading a subscribed module', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $other = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($module)->create();
    Subscription::factory()->for($editor)->for($other)->editor()->create();
    actingAs($editor);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertForbidden();
});

test('a flagged proofreader without a subscription is forbidden', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $proofreader = User::factory()->create();
    Membership::factory()->for($proofreader)->for($system)->proofreader()->create();
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertForbidden();
});

test('store is forbidden for subscribers who are not proofreaders', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $subscriber = User::factory()->create();
    Membership::factory()->for($subscriber)->for($system)->create();
    Subscription::factory()->for($subscriber)->for($module)->create();
    actingAs($subscriber);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertForbidden();
});

test('store accepts any released rule including parent and child rules independently', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $parent = Rule::factory()->for($module)->create(['number' => '1']);
    $child = Rule::factory()->for($module)->create(['number' => '1.1', 'parent_id' => $parent->id]);
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $parent->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$parent->id.'.count', 1)
        ->assertJsonMissingPath('data.proofreads.rule:'.$child->id);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $child->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.rule:'.$parent->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$child->id.'.count', 1);
});

test('store accepts a root index entry', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Root']);
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'index_entry',
        'entity_id' => $root->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.index_entry:'.$root->id.'.count', 1)
        ->assertJsonPath('data.proofreads.index_entry:'.$root->id.'.me', true);
});

test('store rejects a child index entry', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Root']);
    $child = IndexEntry::factory()->for($module)->create([
        'term' => 'Child',
        'parent_id' => $root->id,
    ]);
    ProofreadFixtures::release($module);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'index_entry',
        'entity_id' => $child->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);

    assertDatabaseMissing('proofreads', [
        'entity_type' => 'index_entry',
        'entity_id' => $child->id,
    ]);
});

test('store accepts released table, vehicle, and ordnance game data', function (GameDataType $type): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => $type,
        'slug' => 'datum-'.$type->value,
    ]);
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'game_datum',
        'entity_id' => $datum->id,
    ])->assertCreated()
        ->assertJsonPath('data.proofreads.game_datum:'.$datum->id.'.count', 1)
        ->assertJsonPath('data.proofreads.game_datum:'.$datum->id.'.me', true);
})->with([
    GameDataType::Table,
    GameDataType::Vehicle,
    GameDataType::Ordnance,
]);

test('store rejects released sop and formation game data', function (GameDataType $type): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $datum = GameDatum::factory()->for($module)->create([
        'type' => $type,
        'slug' => 'datum-'.$type->value,
    ]);
    ProofreadFixtures::release($module);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'game_datum',
        'entity_id' => $datum->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);

    assertDatabaseMissing('proofreads', [
        'entity_type' => 'game_datum',
        'entity_id' => $datum->id,
    ]);
})->with([
    GameDataType::Sop,
    GameDataType::Formation,
]);

test('store rejects draft-only targets', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ProofreadFixtures::release($module);
    $draftRule = Rule::factory()->for($module)->create();
    $draftIndex = IndexEntry::factory()->for($module)->create();
    $draftGameDatum = GameDatum::factory()->for($module)->create();
    actingAs(proofreaderFor($system, $module));

    foreach ([
        ['rule', $draftRule->id],
        ['index_entry', $draftIndex->id],
        ['game_datum', $draftGameDatum->id],
    ] as [$type, $id]) {
        postJson('/api/systems/'.$system->id.'/proofreads', [
            'entity_type' => $type,
            'entity_id' => $id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['entity_id']);
    }

    expect(Proofread::query()->count())->toBe(0);
});

test('store rejects an entity absent from the latest released snapshot', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    $older = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'released_at' => now()->subDay(),
    ]);
    RuleVersion::factory()->create([
        'rule_id' => $rule->id,
        'module_version_id' => $older->id,
    ]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'released_at' => now(),
    ]);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

test('store rejects a target from another system', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $otherSystem = System::factory()->create();
    $otherModule = Module::factory()->for($otherSystem)->create();
    $otherRule = Rule::factory()->for($otherModule)->create();
    ProofreadFixtures::release($otherModule);
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $otherRule->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);

    expect(Proofread::query()->count())->toBe(0);
});

test('store rejects an invalid entity type', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'bogus',
        'entity_id' => $rule->id,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_type']);
});

test('store rejects malformed target fields', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ProofreadFixtures::release($module);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => ['not-a-string'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

test('store rejects an unknown entity id', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ProofreadFixtures::release($module);
    actingAs(proofreaderFor($system, $module));

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => Str::ulid(),
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

// ── persistence ──────────────────────────────────────────────────────────────

test('marks survive draft edits and new module releases', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create(['content' => 'Original.']);
    ProofreadFixtures::release($module);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    $rule->update(['content' => 'Draft edit.']);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);

    ProofreadFixtures::release($module);

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);
});

test('marks survive a back-edit', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create(['content' => 'Original.']);
    $version = ProofreadFixtures::release($module);
    $snapshot = RuleVersion::query()
        ->where('module_version_id', $version->id)
        ->where('rule_id', $rule->id)
        ->sole();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/versions/'.$version->id.'/amend', [
        'entity_type' => 'rule',
        'entity_id' => $snapshot->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Back-edited.'],
    ])->assertSuccessful();

    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);
});

// ── delete ───────────────────────────────────────────────────────────────────

test('delete removes only the caller mark and returns 404 when no mark remains', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $me = proofreaderFor($system, $module);
    $other = proofreaderFor($system, $module);

    actingAs($me);
    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    actingAs($other);
    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    actingAs($me);
    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertNoContent();

    assertDatabaseMissing('proofreads', [
        'user_id' => $me->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    actingAs($other);
    getJson('/api/systems/'.$system->id.'/proofreads')
        ->assertOk()
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.count', 1)
        ->assertJsonPath('data.proofreads.rule:'.$rule->id.'.me', true);

    actingAs($me);
    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertNotFound();
});

test('delete validates the released target', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    ProofreadFixtures::release($module);
    $draftOnly = Rule::factory()->for($module)->create();
    actingAs(proofreaderFor($system, $module));

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$draftOnly->id)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_id']);
});

// ── reset per module ─────────────────────────────────────────────────────────

test('a system admin reset clears the target module marks only and returns no content', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $otherModule = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Root']);
    $table = GameDatum::factory()->for($module)->create(['type' => GameDataType::Table, 'slug' => 'table']);
    $vehicle = GameDatum::factory()->for($module)->create(['type' => GameDataType::Vehicle, 'slug' => 'vehicle']);
    $ordnance = GameDatum::factory()->for($module)->create(['type' => GameDataType::Ordnance, 'slug' => 'ordnance']);
    $historicalRule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $historicalRule->update(['module_id' => $otherModule->id]);
    $otherRule = Rule::factory()->for($otherModule)->create();
    ProofreadFixtures::release($otherModule);

    $oldStableRuleId = $historicalRule->id;

    $proofreader = proofreaderFor($system, $module);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();

    $entityTargets = [
        ['rule', $rule->id],
        ['rule', $oldStableRuleId],
        ['index_entry', $root->id],
        ['game_datum', $table->id],
        ['game_datum', $vehicle->id],
        ['game_datum', $ordnance->id],
        ['rule', $otherRule->id],
    ];
    foreach ($entityTargets as [$type, $id]) {
        Proofread::query()->create([
            'user_id' => $proofreader->id,
            'system_id' => $system->id,
            'entity_type' => $type,
            'entity_id' => $id,
        ]);
    }

    actingAs($admin);

    $response = deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertNoContent();
    expect($response->getContent())->toBe('');

    foreach (['rule:'.$rule->id, 'rule:'.$oldStableRuleId, 'index_entry:'.$root->id, 'game_datum:'.$table->id, 'game_datum:'.$vehicle->id, 'game_datum:'.$ordnance->id] as $key) {
        [$type, $id] = explode(':', $key, 2);
        assertDatabaseMissing('proofreads', [
            'system_id' => $system->id,
            'entity_type' => $type,
            'entity_id' => $id,
        ]);
    }

    assertDatabaseHas('proofreads', [
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $otherRule->id,
    ]);
});

test('reset succeeds for a module with no marks or content', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertNoContent();
});

test('reset is denied for a module editor', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    $editor = User::factory()->create();
    Membership::factory()->for($editor)->for($system)->create();
    Subscription::factory()->for($editor)->for($module)->editor()->create();
    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
    actingAs($editor);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertForbidden();

    assertDatabaseHas('proofreads', [
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
});

test('reset is denied for plain members and non-members', function (string $role): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);

    $user = User::factory()->create();
    if ($role === 'plain member') {
        Membership::factory()->for($user)->for($system)->create();
        Subscription::factory()->for($user)->for($module)->create();
    }

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertForbidden();

    assertDatabaseHas('proofreads', [
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
})->with(['plain member', 'non-member']);

test('a super admin bypasses reset authorization without a membership', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    Proofread::query()->create([
        'user_id' => $proofreader->id,
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
    actingAs(ModelFixtures::superAdmin());

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertNoContent();

    assertDatabaseMissing('proofreads', [
        'system_id' => $system->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
});

test('reset requires authentication and rejects unknown or mismatched routes', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $otherSystem = System::factory()->create();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/proofreads')
        ->assertUnauthorized();

    actingAs(ModelFixtures::superAdmin());

    deleteJson('/api/systems/nonexistent/modules/'.$module->id.'/proofreads')
        ->assertNotFound();
    deleteJson('/api/systems/'.$system->id.'/modules/nonexistent/proofreads')
        ->assertNotFound();
    deleteJson('/api/systems/'.$otherSystem->id.'/modules/'.$module->id.'/proofreads')
        ->assertNotFound();
});

test('delete is forbidden when the caller no longer qualifies to proofread', function (): void {
    [$system, $module] = ModelFixtures::systemWithModule();
    $rule = Rule::factory()->for($module)->create();
    ProofreadFixtures::release($module);
    $proofreader = proofreaderFor($system, $module);
    actingAs($proofreader);

    postJson('/api/systems/'.$system->id.'/proofreads', [
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ])->assertCreated();

    Membership::query()
        ->where('user_id', $proofreader->id)
        ->where('system_id', $system->id)
        ->update(['proofreader' => false]);

    deleteJson('/api/systems/'.$system->id.'/proofreads/rule/'.$rule->id)
        ->assertForbidden();

    assertDatabaseHas('proofreads', [
        'user_id' => $proofreader->id,
        'entity_type' => 'rule',
        'entity_id' => $rule->id,
    ]);
});
