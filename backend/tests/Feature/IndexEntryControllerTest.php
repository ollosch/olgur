<?php

declare(strict_types=1);

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\IndexEntry;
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

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $url = str_replace(['{system}', '{module}', '{indexEntry}'], [$system->id, $module->id, $entry->id], $path);

    $this->$method($url)->assertUnauthorized();
})->with([
    'index' => ['getJson',    '/api/systems/{system}/modules/{module}/index-entries'],
    'store' => ['postJson',   '/api/systems/{system}/modules/{module}/index-entries'],
    'show' => ['getJson',    '/api/systems/{system}/modules/{module}/index-entries/{indexEntry}'],
    'update' => ['patchJson',  '/api/systems/{system}/modules/{module}/index-entries/{indexEntry}'],
    'destroy' => ['deleteJson', '/api/systems/{system}/modules/{module}/index-entries/{indexEntry}'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns index entries for the module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($module)->count(3)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertSuccessful();

    expect($response->json('data'))->toHaveCount(3);
});

test('index returns index entries ordered by term', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($module)->create(['term' => 'Charlie']);
    IndexEntry::factory()->for($module)->create(['term' => 'Alpha']);
    IndexEntry::factory()->for($module)->create(['term' => 'Bravo']);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertSuccessful();

    $terms = collect($response->json('data'))->pluck('term')->all();
    expect($terms)->toBe(['Alpha', 'Bravo', 'Charlie']);
});

test('index breaks equal term ties by id', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'term' => 'Shared',
        'parent_id' => null,
    ]);
    IndexEntry::factory()->for($module)->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'term' => 'Shared',
        'parent_id' => IndexEntry::factory()->for($module)->create([
            'term' => 'Parent',
            'parent_id' => null,
        ])->id,
    ]);

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertSuccessful();

    $ids = collect($response->json('data'))->pluck('id')->all();
    expect($ids)->toBe([
        IndexEntry::query()->where('term', 'Parent')->sole()->id,
        '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        '01ARZ3NDEKTSV4RRFFQ69G5FAM',
    ]);
});

test('index does not return index entries from other modules', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($other)->count(2)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertSuccessful();

    expect($response->json('data'))->toBeEmpty();
});

// ── store ────────────────────────────────────────────────────────────────────

test('store creates an index entry within a module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $payload = [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => 'See also: Flanking.',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $payload)
        ->assertCreated();

    $response->assertJsonPath('data.term', 'Ambush');
    $response->assertJsonPath('data.definition', 'A surprise attack.');
    $response->assertJsonPath('data.module_id', $module->id);

    assertDatabaseHas('index_entries', ['term' => 'Ambush', 'module_id' => $module->id]);
});

test('store and update reject the same invalid index entry fields', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'parent_id' => 123,
        'term' => 123,
        'definition' => [],
        'notes' => [],
        'relations' => ['rule_refs' => 'not-an-array', 'see_also' => [123]],
        'classification' => 'bogus',
    ];

    $storeErrors = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $invalid)
        ->assertUnprocessable()
        ->json('errors');

    $updateErrors = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $invalid)
        ->assertUnprocessable()
        ->json('errors');

    expect(array_keys($storeErrors))->toEqualCanonicalizing(array_keys($updateErrors))
        ->and(array_keys($storeErrors))->toContain(
            'parent_id',
            'term',
            'definition',
            'notes',
            'relations.rule_refs',
            'relations.see_also.0',
            'classification',
        );
});

test('store and update persist only validated index entry payloads and classification', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $storeResponse = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => 'Notes.',
        'relations' => [
            'rule_refs' => ['A.1'],
            'see_also' => ['Flanking'],
            'extra' => 'ignored',
        ],
        'classification' => 'typo',
        'id' => 'forged-id',
        'extra' => 'ignored',
    ])
        ->assertCreated()
        ->assertJsonPath('data.module_id', $module->id)
        ->assertJsonPath('data.relations', [
            'rule_refs' => ['A.1'],
            'see_also' => ['Flanking'],
        ]);

    $entryId = $storeResponse->json('data.id');

    expect($entryId)->not->toBe('forged-id');

    $createChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $entryId)
        ->where('change_type', 'create')
        ->sole();

    expect($createChange->classification)->toBe(DraftChangeClassification::Typo);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entryId, [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'Updated definition.',
        'notes' => 'Notes.',
        'relations' => [
            'rule_refs' => ['A.1'],
            'see_also' => ['Flanking'],
            'extra' => 'ignored',
        ],
        'classification' => 'typo',
        'id' => 'forged-update-id',
        'extra' => 'ignored',
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.id', $entryId)
        ->assertJsonPath('data.definition', 'Updated definition.')
        ->assertJsonPath('data.relations', [
            'rule_refs' => ['A.1'],
            'see_also' => ['Flanking'],
        ]);

    $updateChange = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->where('entity_type', 'index_entry')
        ->where('entity_id', $entryId)
        ->where('change_type', 'update')
        ->sole();

    expect($updateChange->classification)->toBe(DraftChangeClassification::Typo)
        ->and($updateChange->content_after['definition'])->toBe('Updated definition.');
});

test('store requires term', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'parent_id',
            'term',
            'definition',
            'notes',
            'relations.rule_refs',
            'relations.see_also',
        ]);
});

test('store requires parent_id and both relation lists', function (string $field): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $payload = [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];

    if ($field === 'parent_id') {
        unset($payload['parent_id']);
    } else {
        unset($payload['relations'][str_replace('relations.', '', $field)]);
    }

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with(['parent_id', 'relations.rule_refs', 'relations.see_also']);

test('store and update reject oversize index entry columns with 422', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'parent_id' => null,
        'term' => str_repeat('a', 256),
        'definition' => str_repeat('a', 65536),
        'notes' => str_repeat('a', 65536),
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['term', 'definition', 'notes']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['term', 'definition', 'notes']);

    assertDatabaseHas('index_entries', [
        'id' => $entry->id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
    ]);
});

test('store and update reject over-bound index entry relations', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $invalid = [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'Def.',
        'notes' => '',
        'relations' => [
            'rule_refs' => array_fill(0, 501, 'A.1'),
            'see_also' => array_fill(0, 501, 'Flanking'),
        ],
    ];

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['relations.rule_refs', 'relations.see_also']);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $invalid)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['relations.rule_refs', 'relations.see_also']);

    $longRef = str_repeat('a', 256);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'Def.',
        'notes' => '',
        'relations' => [
            'rule_refs' => [$longRef],
            'see_also' => [$longRef],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['relations.rule_refs.0', 'relations.see_also.0']);
});

test('store rejects duplicate term within the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($module)->create(['term' => 'Duplicate']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Duplicate',
        'definition' => 'Def.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['term']);
});

test('store rejects duplicate term under the same parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    IndexEntry::factory()->for($module)->create(['term' => 'Duplicate', 'parent_id' => $parent->id]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'term' => 'Duplicate',
        'parent_id' => $parent->id,
        'definition' => 'Def.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['term']);
});

test('store allows the same term under different parents', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parentA = IndexEntry::factory()->for($module)->create(['term' => 'Parent A']);
    $parentB = IndexEntry::factory()->for($module)->create(['term' => 'Parent B']);

    actingAs($user);

    foreach ([$parentA, $parentB] as $parent) {
        postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
            'term' => 'Shared',
            'parent_id' => $parent->id,
            'definition' => 'Def.',
            'notes' => '',
            'relations' => ['rule_refs' => [], 'see_also' => []],
        ])->assertCreated();
    }

    expect(IndexEntry::query()->where('term', 'Shared')->count())->toBe(2);
});

test('store allows the same term at the root and under a parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    IndexEntry::factory()->for($module)->create(['term' => 'Shared']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'term' => 'Shared',
        'parent_id' => $parent->id,
        'definition' => 'Def.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])->assertCreated();
});

test('store allows the same term in a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    IndexEntry::factory()->for($other)->create(['term' => 'Shared']);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Shared',
        'definition' => 'Def.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])->assertCreated();
});

test('store accepts rule_refs and see_also as arrays', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Concept',
        'definition' => 'A core concept.',
        'notes' => 'Related concepts apply.',
        'relations' => ['rule_refs' => ['A.1', 'B.2'], 'see_also' => ['Other Term']],
    ])->assertCreated();

    $response->assertJsonPath('data.relations.rule_refs', ['A.1', 'B.2']);
    $response->assertJsonPath('data.relations.see_also', ['Other Term']);
});

test('store rejects invalid parent_id from a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $foreignParent = IndexEntry::factory()->for($other)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => $foreignParent->id,
        'term' => 'Child',
        'definition' => 'A child entry.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('store accepts valid parent_id within the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'term' => 'Child Entry',
        'parent_id' => $parent->id,
        'definition' => 'A child entry.',
        'notes' => 'Inherits from parent.',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertCreated()
        ->assertJsonPath('data.parent_id', $parent->id);
});

test('update rejects duplicate term under the same parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    $sibling = IndexEntry::factory()->for($module)->create(['term' => 'Duplicate', 'parent_id' => $parent->id]);
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Other', 'parent_id' => $parent->id]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $parent->id,
        'term' => $sibling->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['term']);
});

test('update rejects a payload without parent_id instead of falling back to the stored parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create(['term' => 'Parent']);
    IndexEntry::factory()->for($module)->create(['term' => 'Duplicate', 'parent_id' => $parent->id]);
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Other', 'parent_id' => $parent->id]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'term' => 'Duplicate',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id']);

    expect($entry->fresh()->term)->toBe('Other');
});

test('update requires each index entry field', function (string $field): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $payload = [
        'parent_id' => $entry->parent_id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];
    unset($payload[$field]);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with(['term', 'definition', 'notes']);

test('update requires both relation lists', function (string $relation): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $relations = ['rule_refs' => [], 'see_also' => []];
    unset($relations[$relation]);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => $relations,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['relations.'.$relation]);
})->with(['rule_refs', 'see_also']);

test('update allows the same term under a different parent', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parentA = IndexEntry::factory()->for($module)->create(['term' => 'Parent A']);
    $parentB = IndexEntry::factory()->for($module)->create(['term' => 'Parent B']);
    IndexEntry::factory()->for($module)->create(['term' => 'Shared', 'parent_id' => $parentA->id]);
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Other', 'parent_id' => $parentB->id]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $parentB->id,
        'term' => 'Shared',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.term', 'Shared');
});

test('update rejects a parent from a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $foreignParent = IndexEntry::factory()->for($other)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $foreignParent->id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update rejects setting an index entry parent to itself', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update rejects setting an index entry parent to one of its descendants', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    $child = IndexEntry::factory()->for($module)->create(['parent_id' => $entry->id]);
    $grandchild = IndexEntry::factory()->for($module)->create(['parent_id' => $child->id]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $grandchild->id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['parent_id' => 'The selected parent is not valid for this tree.']);
});

test('update accepts a valid parent from the same module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $parent = IndexEntry::factory()->for($module)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $parent->id,
        'term' => $entry->term,
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.parent_id', $parent->id);
});

// ── show ─────────────────────────────────────────────────────────────────────

test('show returns a single index entry', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $response = getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertSuccessful();

    $response->assertJsonPath('data.id', $entry->id);
    $response->assertJsonPath('data.module_id', $module->id);
});

test('show returns 404 for index entry belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($other)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertNotFound();
});

// ── update ───────────────────────────────────────────────────────────────────

test('update modifies an index entry', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    $response = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Updated Term',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertSuccessful();

    $response->assertJsonPath('data.term', 'Updated Term');
    assertDatabaseHas('index_entries', ['id' => $entry->id, 'term' => 'Updated Term']);
});

test('update succeeds when keeping the same term', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create(['term' => 'Alpha']);

    actingAs($user);

    $response = patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Alpha',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertSuccessful();

    $response->assertJsonPath('data.term', 'Alpha');
    assertDatabaseHas('index_entries', ['id' => $entry->id, 'term' => 'Alpha']);
});

test('update returns 404 for index entry belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($other)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Hacked',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ])
        ->assertNotFound();
});

// ── destroy ───────────────────────────────────────────────────────────────────

test('destroy deletes an index entry', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertNoContent();

    assertDatabaseMissing('index_entries', ['id' => $entry->id]);
});

test('typed index entry endpoints record create update and delete draft changes', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    $payload = [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => ['rule_refs' => [], 'see_also' => []],
    ];

    $response = postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', $payload)
        ->assertCreated();

    $entryId = $response->json('data.id');

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entryId, [
        ...$payload,
        'definition' => 'Updated definition.',
    ])->assertSuccessful();

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entryId)
        ->assertNoContent();

    $changes = ModuleDraftChange::query()
        ->where('module_id', $module->id)
        ->get();

    expect($changes->pluck('change_type')->all())->toEqualCanonicalizing(['create', 'update', 'delete'])
        ->and($changes->pluck('entity_type')->unique()->all())->toBe([ContentEntityType::IndexEntry])
        ->and($module->refresh()->draft_revision)->toBe(3);
});

test('destroy returns 404 for index entry belonging to a different module', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($other)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertNotFound();
});

// ── authorization ─────────────────────────────────────────────────────────────

test('regular user cannot list index entries', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertForbidden();
});

test('regular user cannot view an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertForbidden();
});

test('regular user cannot create an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', ['parent_id' => null, 'term' => 'Test', 'definition' => 'Def.', 'notes' => 'Notes.', 'relations' => ['rule_refs' => [], 'see_also' => []]])
        ->assertForbidden();
});

test('regular user cannot update an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Hacked',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertForbidden();
});

test('regular user cannot delete an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertForbidden();
});

// ── module subscriber authorization ──────────────────────────────────────────

test('module subscriber cannot list draft index entries', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries')
        ->assertForbidden();
});

test('module subscriber cannot view a draft index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    getJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertForbidden();
});

test('module subscriber cannot create an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', ['parent_id' => null, 'term' => 'Test', 'definition' => 'Def.', 'notes' => 'Notes.', 'relations' => ['rule_refs' => [], 'see_also' => []]])
        ->assertForbidden();
});

test('module subscriber cannot update an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Hacked',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertForbidden();
});

test('module subscriber cannot delete an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertForbidden();
});

// ── module editor authorization ──────────────────────────────────────────────

test('module editor can create an index entry in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', ['parent_id' => null, 'term' => 'Editor Term', 'definition' => 'Editor definition.', 'notes' => 'Editor notes.', 'relations' => ['rule_refs' => [], 'see_also' => []]])
        ->assertCreated();
});

test('module editor of module A cannot create an index entry in module B', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/index-entries', ['parent_id' => null, 'term' => 'Editor Term', 'definition' => 'Def.', 'notes' => 'Notes.', 'relations' => ['rule_refs' => [], 'see_also' => []]])
        ->assertForbidden();
});

test('module editor can update an index entry in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Editor Updated',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertSuccessful();
});

test('module editor cannot update an index entry in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Hacked',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertForbidden();
});

test('module editor can delete an index entry in their module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertNoContent();
});

test('module editor cannot delete an index entry in another module', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $moduleA = Module::factory()->for($system)->create();
    $moduleB = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($moduleB)->create();
    Subscription::factory()->for($user)->for($moduleA)->editor()->create();
    Subscription::factory()->for($user)->for($moduleB)->create(['editor' => false]);

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$moduleB->id.'/index-entries/'.$entry->id)
        ->assertForbidden();
});

// ── system admin authorization ───────────────────────────────────────────────

test('system admin can create an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', ['parent_id' => null, 'term' => 'Admin Term', 'definition' => 'Admin definition.', 'notes' => 'Admin notes.', 'relations' => ['rule_refs' => [], 'see_also' => []]])
        ->assertCreated();
});

test('system admin can update an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => $entry->parent_id,
        'term' => 'Admin Updated',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => ['rule_refs' => $entry->relations['rule_refs'] ?? [], 'see_also' => $entry->relations['see_also'] ?? []],
    ])
        ->assertSuccessful();
});

test('system admin can delete an index entry', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $entry = IndexEntry::factory()->for($module)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();

    actingAs($user);

    deleteJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id)
        ->assertNoContent();
});

// ── index entry rule-reference range validation ──────────────────────────────

test('store rejects a reversed same-module range in rule_refs without writing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => '1.2', 'sort_order' => 1]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => [
            'rule_refs' => ['1.1-1.2', '1.2-1.1'],
            'see_also' => [],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'relations.rule_refs.1' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    assertDatabaseMissing('index_entries', ['term' => 'Ambush', 'module_id' => $module->id]);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('update rejects a reversed same-module range in rule_refs without writing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Rule::factory()->for($module)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($module)->create(['number' => '1.2', 'sort_order' => 1]);
    $entry = IndexEntry::factory()->for($module)->create([
        'term' => 'Ambush',
        'relations' => ['rule_refs' => ['1.1'], 'see_also' => []],
    ]);

    actingAs($user);

    patchJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries/'.$entry->id, [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => $entry->definition,
        'notes' => $entry->notes,
        'relations' => [
            'rule_refs' => ['1.2-1.1'],
            'see_also' => [],
        ],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'relations.rule_refs.0' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    expect($entry->fresh()->relations['rule_refs'])->toBe(['1.1']);
    expect(ModuleDraftChange::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('store accepts forward, equal, unresolved, cross-module, orphan, labeled and trimmed index refs', function (): void {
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

    $refs = [
        '1.1-1.2',
        '1.1-1.1',
        '9.9',
        '1.1-9.9',
        'core:1.1-exp:E.1',
        '1.1-1.9',
        '  core : a.1 - A.2 #Label ',
    ];
    $storedRefs = array_map(trim(...), $refs);

    postJson('/api/systems/'.$system->id.'/modules/'.$module->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => [
            'rule_refs' => $refs,
            'see_also' => [],
        ],
    ])
        ->assertCreated()
        ->assertJsonPath('data.relations.rule_refs', $storedRefs);

    assertDatabaseHas('index_entries', ['term' => 'Ambush', 'module_id' => $module->id]);
});

test('validates global-number index ranges across modules', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    Rule::factory()->for($core)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($core)->create(['number' => '1.2', 'sort_order' => 1]);

    actingAs($user);

    $url = '/api/systems/'.$system->id.'/modules/'.$expansion->id.'/index-entries';
    $payload = [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => ['rule_refs' => ['1.2-1.1'], 'see_also' => []],
    ];

    postJson($url, $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'relations.rule_refs.0' => 'Rule range "1.2-1.1" is reversed: 1.2 comes after 1.1 in document order.',
        ]);

    assertDatabaseMissing('index_entries', ['term' => 'Ambush', 'module_id' => $expansion->id]);

    postJson($url, [
        ...$payload,
        'relations' => ['rule_refs' => ['1.1-1.2'], 'see_also' => []],
    ])->assertCreated();
});

test('validates module-local index ranges against the owning module order', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    Rule::factory()->for($core)->create(['number' => '1.1', 'sort_order' => 0]);
    Rule::factory()->for($core)->create(['number' => '1.2', 'sort_order' => 1]);
    Rule::factory()->for($expansion)->create(['number' => '1.1', 'sort_order' => 1]);
    Rule::factory()->for($expansion)->create(['number' => '1.2', 'sort_order' => 0]);

    actingAs($user);

    postJson('/api/systems/'.$system->id.'/modules/'.$expansion->id.'/index-entries', [
        'parent_id' => null,
        'term' => 'Ambush',
        'definition' => 'A surprise attack.',
        'notes' => '',
        'relations' => ['rule_refs' => ['1.1-1.2'], 'see_also' => []],
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'relations.rule_refs.0' => 'Rule range "1.1-1.2" is reversed: 1.1 comes after 1.2 in document order.',
        ]);

    assertDatabaseMissing('index_entries', ['term' => 'Ambush', 'module_id' => $expansion->id]);
});
