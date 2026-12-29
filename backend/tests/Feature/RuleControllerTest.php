<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

beforeEach(function (): void {
    $this->payload = [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Test Rule',
        'content' => 'Rule content.',
        'sort_order' => 1,
    ];
});

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $url = str_replace(['{system}', '{module}', '{rule}'], [$system->id, $module->id, $rule->id], $path);

    $this->$method($url)->assertUnauthorized();
})->with([
    'index' => ['getJson',    '/api/systems/{system}/modules/{module}/rules'],
    'store' => ['postJson',   '/api/systems/{system}/modules/{module}/rules'],
    'show' => ['getJson',    '/api/systems/{system}/modules/{module}/rules/{rule}'],
    'update' => ['patchJson',  '/api/systems/{system}/modules/{module}/rules/{rule}'],
    'destroy' => ['deleteJson', '/api/systems/{system}/modules/{module}/rules/{rule}'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns rules for the module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->count(3)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('index returns rules ordered by sort_order', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => 'C', 'sort_order' => 30]);
    Rule::factory()->for($module)->create(['number' => 'A', 'sort_order' => 10]);
    Rule::factory()->for($module)->create(['number' => 'B', 'sort_order' => 20]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertSuccessful();

    $numbers = collect($response->json('data'))->pluck('number')->all();
    expect($numbers)->toBe(['A', 'B', 'C']);
});

test('index breaks equal sort_order ties by id', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'number' => 'High',
        'sort_order' => 10,
    ]);
    Rule::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'number' => 'Low',
        'sort_order' => 10,
    ]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertSuccessful();

    $numbers = collect($response->json('data'))->pluck('number')->all();
    expect($numbers)->toBe(['Low', 'High']);
});

test('index does not return rules from other modules', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    Rule::factory()->for($other)->count(2)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

// ── store ────────────────────────────────────────────────────────────────────

test('store creates a rule within a module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $this->payload)
        ->assertCreated()
        ->assertJsonPath('data.number', $this->payload['number'])
        ->assertJsonPath('data.title', $this->payload['title'])
        ->assertJsonPath('data.module_id', $module->id);

    assertDatabaseHas('rules', ['number' => $this->payload['number'], 'module_id' => $module->id]);
});

test('store and update reject the same invalid rule fields', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'parent_id' => 123,
        'number' => 123,
        'title' => [],
        'content' => [],
        'sort_order' => 'first',
        'classification' => 'bogus',
    ];

    $storeErrors = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $invalid)
        ->assertUnprocessable()
        ->json('errors');

    $updateErrors = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, $invalid)
        ->assertUnprocessable()
        ->json('errors');

    expect(array_keys($storeErrors))->toEqualCanonicalizing(array_keys($updateErrors))
        ->and(array_keys($storeErrors))->toContain('parent_id', 'number', 'title', 'content', 'sort_order', 'classification');
});

test('store and update persist only validated rule payloads and classification', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $storeResponse = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        ...$this->payload,
        'classification' => 'typo',
        'id' => 'forged-id',
        'extra' => 'ignored',
    ])
        ->assertCreated()
        ->assertJsonPath('data.module_id', $module->id);

    $ruleId = $storeResponse->json('data.id');

    expect($ruleId)->not->toBe('forged-id');

    $createChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'rule')
        ->where('entity_id', $ruleId)
        ->where('change_type', 'create')
        ->sole();

    expect($createChange->classification)->toBe(DraftChangeClassification::Typo);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$ruleId, [
        ...$this->payload,
        'title' => 'Updated Title',
        'classification' => 'typo',
        'id' => 'forged-update-id',
        'extra' => 'ignored',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.id', $ruleId)
        ->assertJsonPath('data.title', 'Updated Title');

    $updateChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'rule')
        ->where('entity_id', $ruleId)
        ->where('change_type', 'update')
        ->sole();

    expect($updateChange->classification)->toBe(DraftChangeClassification::Typo)
        ->and($updateChange->content_after['title'])->toBe('Updated Title');
});

test('store requires number and title', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id', 'number', 'title', 'content', 'sort_order']);
});

test('store requires the parent_id key even when null', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
            'number' => 'A.1',
            'title' => 'Test Rule',
            'content' => 'Rule content.',
            'sort_order' => 1,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);
});

test('update requires every rule field including parent_id', function (string $field): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    $payload = [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ];
    unset($payload[$field]);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with(['parent_id', 'number', 'title', 'content', 'sort_order']);

test('store and update reject oversize rule columns with 422', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'parent_id' => null,
        'number' => str_repeat('a', 256),
        'title' => str_repeat('a', 256),
        'content' => str_repeat('a', 65536),
        'sort_order' => 1,
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number', 'title', 'content']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number', 'title', 'content']);

    assertDatabaseHas('rules', [
        'id' => $rule->id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
    ]);
});

test('store rejects duplicate number within the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create($this->payload);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $this->payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number']);
});

test('store rejects same-module duplicate numbers using the rule-number collation for local-number systems', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
            ...$this->payload,
            'number' => 'a.1',
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number' => 'The number has already been taken.']);
});

test('store allows same number in a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Rule::factory()->for($moduleB)->create($this->payload);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$moduleA->id.'/rules', $this->payload)
        ->assertCreated();
});

test('store accepts a cross-module duplicate for a core module without global rule numbers', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $coreModule = Module::factory()->for($system)->create(['is_core' => true]);
    $otherModule = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($otherModule)->create($this->payload);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$coreModule->id.'/rules', $this->payload)
        ->assertCreated();
});

test('store rejects cross-module duplicate when global_rule_numbers is true', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['config' => ['global_rule_numbers' => true]]);
    $moduleA = Module::factory()->for($system)->create(['is_core' => false]);
    $moduleB = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($moduleA)->create($this->payload);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules', $this->payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number']);
});

test('store accepts cross-module duplicate for non-core module when global_rule_numbers is false', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['config' => ['global_rule_numbers' => false]]);
    $moduleA = Module::factory()->for($system)->create(['is_core' => false]);
    $moduleB = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($moduleA)->create($this->payload);

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules', $this->payload)
        ->assertCreated();
});

test('store rejects invalid parent_id from a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $foreignParent = Rule::factory()->for($other)->create();

    actingAs($user)
        ->postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
            'parent_id' => $foreignParent->id,
            'number' => 'A.1',
            'title' => 'Child',
            'content' => 'Child content.',
            'sort_order' => 1,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('store accepts valid parent_id within the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = Rule::factory()->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'number' => 'A.1.1',
        'title' => 'Child Rule',
        'parent_id' => $parent->id,
        'content' => 'Child rule content.',
        'sort_order' => 1,
    ])
        ->assertCreated()
        ->assertJsonPath('data.parent_id', $parent->id);
});

test('update rejects a parent from a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $foreignParent = Rule::factory()->for($other)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $foreignParent->id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update rejects setting a rule parent to itself', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update rejects setting a rule parent to one of its descendants', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    $child = Rule::factory()->for($module)->create(['parent_id' => $rule->id]);
    $grandchild = Rule::factory()->for($module)->create(['parent_id' => $child->id]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $grandchild->id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update accepts a valid parent from the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = Rule::factory()->for($module)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $parent->id,
        'number' => $rule->number,
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.parent_id', $parent->id);
});

// ── show ─────────────────────────────────────────────────────────────────────

test('show returns a single rule', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertSuccessful();

    $response->assertJsonPath('data.id', $rule->id);
    $response->assertJsonPath('data.module_id', $module->id);
});

test('show returns 404 for rule belonging to a different module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($other)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertNotFound();
});

// ── update ───────────────────────────────────────────────────────────────────

test('update modifies a rule', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    $response = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Updated Title',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertSuccessful();

    $response->assertJsonPath('data.title', 'Updated Title');
    assertDatabaseHas('rules', ['id' => $rule->id, 'title' => 'Updated Title']);
});

test('update allows cross-module duplicate for core module without global rule numbers', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $coreModule = Module::factory()->for($system)->create(['is_core' => true]);
    $otherModule = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($otherModule)->create(['number' => 'A1.1']);
    $coreRule = Rule::factory()->for($coreModule)->create(['number' => 'B1.1']);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$coreModule->id.'/rules/'.$coreRule->id, [
        'parent_id' => $coreRule->parent_id,
        'number' => 'A1.1',
        'title' => $coreRule->title,
        'content' => $coreRule->content,
        'sort_order' => $coreRule->sort_order,
    ])->assertSuccessful();
});

test('update rejects cross-module duplicate when global_rule_numbers is true', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['config' => ['global_rule_numbers' => true]]);
    $moduleA = Module::factory()->for($system)->create(['is_core' => false]);
    $moduleB = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($moduleA)->create(['number' => 'A1.1']);
    $ruleB = Rule::factory()->for($moduleB)->create(['number' => 'B1.1']);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules/'.$ruleB->id, [
        'parent_id' => $ruleB->parent_id,
        'number' => 'A1.1',
        'title' => $ruleB->title,
        'content' => $ruleB->content,
        'sort_order' => $ruleB->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number']);
});

test('update allows cross-module duplicate for non-core module when global_rule_numbers is false', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['config' => ['global_rule_numbers' => false]]);
    $moduleA = Module::factory()->for($system)->create(['is_core' => false]);
    $moduleB = Module::factory()->for($system)->create(['is_core' => false]);
    Rule::factory()->for($moduleA)->create(['number' => 'A1.1']);
    $ruleB = Rule::factory()->for($moduleB)->create(['number' => 'B1.1']);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules/'.$ruleB->id, [
        'parent_id' => $ruleB->parent_id,
        'number' => 'A1.1',
        'title' => $ruleB->title,
        'content' => $ruleB->content,
        'sort_order' => $ruleB->sort_order,
    ])
        ->assertOk();
});

test('update rejects duplicate number within the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => 'A.1']);
    $rule = Rule::factory()->for($module)->create(['number' => 'B.1']);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => 'A.1',
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['number' => 'The number has already been taken.']);

    assertDatabaseHas('rules', ['id' => $rule->id, 'number' => 'B.1']);
});

test('update returns 404 for rule belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($other)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Hacked',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertNotFound();
});

// ── destroy ──────────────────────────────────────────────────────────────────

test('destroy deletes a rule', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertNoContent();
});

test('typed rule endpoints record create update and delete draft changes', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', $this->payload)
        ->assertCreated();

    $ruleId = $response->json('data.id');

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$ruleId, [
        ...$this->payload,
        'title' => 'Updated Title',
    ])->assertSuccessful();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$ruleId)
        ->assertNoContent();

    $changes = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->get();

    expect($changes->pluck('change_type')->all())->toEqualCanonicalizing(['create', 'update', 'delete'])
        ->and($changes->pluck('entity_type')->unique()->all())->toBe([ContentEntityType::Rule])
        ->and($module->refresh()->draft_revision)->toBe(3);
});

test('destroy returns 404 for rule belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($other)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertNotFound();
});

// ── authorization ────────────────────────────────────────────────────────────

test('regular user cannot list rules', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertForbidden();
});

test('regular user cannot view a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertForbidden();
});

test('regular user cannot create a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Test',
        'content' => 'Content.',
        'sort_order' => 1,
    ])->assertForbidden();
});

test('regular user cannot update a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Hacked',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertForbidden();
});

test('regular user cannot delete a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertForbidden();
});

// ── module subscriber authorization ──────────────────────────────────────────

test('module subscriber cannot list draft rules', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules')
        ->assertForbidden();
});

test('module subscriber cannot view a draft rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertForbidden();
});

test('module subscriber cannot create a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Test',
        'content' => 'Content.',
        'sort_order' => 1,
    ])->assertForbidden();
});

test('module subscriber cannot update a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Hacked',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertForbidden();
});

test('module subscriber cannot delete a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertForbidden();
});

// ── editor authorization ───────────────────────────────────────────────────────

test('module editor can create a rule in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'parent_id' => null,
        'number' => 'E.1',
        'title' => 'Editor Rule',
        'content' => 'Editor rule content.',
        'sort_order' => 1,
    ])->assertCreated();
});

test('module editor of module A cannot create a rule in module B', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules', [
        'parent_id' => null,
        'number' => 'E.1',
        'title' => 'Editor Rule',
        'content' => 'Editor rule content.',
        'sort_order' => 1,
    ])->assertForbidden();
});

test('module editor can update a rule in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Editor Updated',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertSuccessful();
});

test('module editor cannot update a rule in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Hacked',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertForbidden();
});

test('module editor can delete a rule in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertNoContent();
});

test('module editor cannot delete a rule in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/rules/'.$rule->id)
        ->assertForbidden();
});

// ── system admin authorization ───────────────────────────────────────────────

test('system admin can create a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        'parent_id' => null,
        'number' => 'A.1',
        'title' => 'Admin Rule',
        'content' => 'Admin rule content.',
        'sort_order' => 1,
    ])->assertCreated();
});

test('system admin can update a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => $rule->parent_id,
        'number' => $rule->number,
        'title' => 'Admin Updated',
        'content' => $rule->content,
        'sort_order' => $rule->sort_order,
    ])
        ->assertSuccessful();
});

test('system admin can delete a rule', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id)
        ->assertNoContent();
});

// ── rule-reference range validation ─────────────────────────────────────────

test('store rejects a reversed same-module range in rule content without writing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => '1.2', 'sort_order' => 1]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        ...$this->payload,
        'number' => 'N.1',
        'content' => 'See {{L:1.2-1.1}}.',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    assertDatabaseMissing('rules', ['number' => 'N.1', 'module_id' => $module->id]);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('update rejects a reversed same-module range without writing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    $rule = Rule::factory()->for($module)->create([
        'number' => '1.2',
        'sort_order' => 1,
        'content' => 'Forward content.',
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => null,
        'number' => '1.2',
        'title' => $rule->title,
        'content' => 'See {{L:1.2-1.1}}.',
        'sort_order' => 1,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    assertDatabaseHas('rules', ['id' => $rule->id, 'content' => 'Forward content.']);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('store accepts forward, equal, unresolved, cross-module, orphan, labeled and trimmed ranges', function (string $content): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $other = Module::factory()->for($system)->create(['slug' => 'exp']);
    $otherRule = Rule::factory()->for($other)->create(['number' => 'E.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => '1.2', 'sort_order' => 1]);
    Rule::factory()->for($module)->create(['number' => 'A.1', 'sort_order' => 2]);
    Rule::factory()->for($module)->create(['number' => 'A.2', 'sort_order' => 3]);
    Rule::factory()->for($module)->create([
        'number' => '1.9',
        'parent_id' => $otherRule->id,
        'sort_order' => 4,
    ]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        ...$this->payload,
        'number' => 'N.1',
        'content' => $content,
    ])
        ->assertCreated()
        ->assertJsonPath('data.content', $content);

    assertDatabaseHas('rules', ['number' => 'N.1', 'module_id' => $module->id, 'content' => $content]);
})->with([
    'forward' => ['See {{L:1.1-1.2}}.'],
    'equal' => ['See {{L:1.1-1.1}}.'],
    'labeled trimmed case-folded' => ['See {{L:  core : a.1 - A.2 #Label }}.'],
    'unresolved single and endpoint' => ['See {{L:9.9}} and {{L:1.1-9.9}}.'],
    'cross-module' => ['See {{L:core:1.1-exp:E.1}}.'],
    'orphan endpoint' => ['See {{L:1.1-1.9}}.'],
]);

test('update rejects a range reversed by the submitted sort order', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    $rule = Rule::factory()->for($module)->create([
        'number' => '1.2',
        'sort_order' => 5,
        'content' => 'Old content.',
    ]);
    Rule::factory()->for($module)->create(['number' => '1.3', 'sort_order' => 10]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => null,
        'number' => '1.2',
        'title' => $rule->title,
        'content' => 'See {{L:1.2-1.3}}.',
        'sort_order' => 20,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.2-1.3" is reversed: 1.2 comes after 1.3 in document order.',
        ]);

    assertDatabaseHas('rules', ['id' => $rule->id, 'content' => 'Old content.', 'sort_order' => 5]);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('update accepts a range made forward by the submitted sort order', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 1]);
    $rule = Rule::factory()->for($module)->create([
        'number' => '1.2',
        'sort_order' => 2,
        'content' => 'See {{L:1.2-1.1}}.',
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => null,
        'number' => '1.2',
        'title' => $rule->title,
        'content' => $rule->content,
        'sort_order' => 0,
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.sort_order', 0);

    assertDatabaseHas('rules', ['id' => $rule->id, 'sort_order' => 0]);
});

test('store applies the prospective rule before validating self ranges', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);

    actingAs($user);

    $url = '/api/systems/'.$system->id.'/modules/'.$module->id.'/rules';

    postJson($url, [
        ...$this->payload,
        'number' => '1.3',
        'content' => 'See {{L:1.3-1.1}}.',
        'sort_order' => 1,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.3-1.1" is reversed: 1.3 comes after 1.1 in document order.',
        ]);

    assertDatabaseMissing('rules', ['number' => '1.3', 'module_id' => $module->id]);

    postJson($url, [
        ...$this->payload,
        'number' => '1.3',
        'content' => 'See {{L:1.1-1.3}}.',
        'sort_order' => 1,
    ])->assertCreated();
});

test('update applies the submitted number before validating self ranges', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create([
        'number' => '9.9',
        'sort_order' => 0,
        'content' => 'Old content.',
    ]);
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 1]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules/'.$rule->id, [
        'parent_id' => null,
        'number' => '1.2',
        'title' => $rule->title,
        'content' => 'See {{L:1.1-1.2}}.',
        'sort_order' => 0,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.1-1.2" is reversed: 1.1 comes after 1.2 in document order.',
        ]);

    assertDatabaseHas('rules', ['id' => $rule->id, 'number' => '9.9', 'content' => 'Old content.']);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('validates global-number ranges across modules and rejects a reversed range without writing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    Rule::factory()->for($core)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($core)->create(['number' => '1.2', 'sort_order' => 1]);

    actingAs($user);

    $url = '/api/systems/'.$system->id.'/modules/'.$expansion->id.'/rules';

    postJson($url, [
        ...$this->payload,
        'number' => 'E.1',
        'content' => 'See {{L:1.2-1.1}}.',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    assertDatabaseMissing('rules', ['number' => 'E.1', 'module_id' => $expansion->id]);

    postJson($url, [
        ...$this->payload,
        'number' => 'E.1',
        'content' => 'See {{L:1.1-1.2}}.',
    ])->assertCreated();
});

test('validates module-local ranges against the owning module order', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    Rule::factory()->for($core)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($core)->create(['number' => '1.2', 'sort_order' => 1]);
    Rule::factory()->for($expansion)->create(['number' => '1.1', 'sort_order' => 1]);
    Rule::factory()->for($expansion)->create(['number' => '1.2', 'sort_order' => 0]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$expansion->id.'/rules', [
        ...$this->payload,
        'number' => 'E.1',
        'content' => 'See {{L:1.1-1.2}}.',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "1.1-1.2" is reversed: 1.1 comes after 1.2 in document order.',
        ]);

    assertDatabaseMissing('rules', ['number' => 'E.1', 'module_id' => $expansion->id]);
});

test('rejects a per-endpoint-qualified reversed range with the authored range in the message', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create(['slug' => 'o']);
    Rule::factory()->for($module)->create(['number' => 'O.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => 'O.2', 'sort_order' => 1]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/rules', [
        ...$this->payload,
        'number' => 'O.3',
        'content' => 'See {{L:o:O.2-o:O.1#Label}}.',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'content' => 'Rule range "o:O.2-o:O.1" is reversed: O.2 comes after O.1 in document order.',
        ]);

    assertDatabaseMissing('rules', ['number' => 'O.3', 'module_id' => $module->id]);
});
