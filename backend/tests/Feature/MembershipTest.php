<?php

declare(strict_types=1);

use App\Actions\ProvisionMembership;
use App\Data\MembershipConfig;
use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\QueryException;

test('a user can only be a member of a system once', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();

    expect(fn () => Membership::factory()->for($user)->for($system)->create())
        ->toThrow(QueryException::class);
});

test('deleting a user cascades to their memberships', function (): void {
    $user = User::factory()->create();
    $membership = Membership::factory()->for($user)->create();

    $user->delete();

    expect(Membership::query()->find($membership->id))->toBeNull();
});

test('deleting a system cascades to its memberships', function (): void {
    $system = System::factory()->create();
    $membership = Membership::factory()->for($system)->create();

    $system->delete();

    expect(Membership::query()->find($membership->id))->toBeNull();
});

// ── Membership::isMember ──────────────────────────────────────────────────────

test('isMember returns true when user has a membership', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $membership = Membership::factory()->for($user)->for($system)->create();

    expect($membership->isMember($user))->toBeTrue();
});

// ── ProvisionMembership ───────────────────────────────────────────────────────

test('provision membership creates a membership with default empty config', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();

    $membership = resolve(ProvisionMembership::class)->execute($user, $system);

    expect($membership->fresh()?->config->toArray())
        ->toBe(MembershipConfig::fromArray([])->toArray());
});

test('provision membership grants editor only to newly created requested module subscriptions', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $existingModule = Module::factory()->for($system)->create();
    $newModule = Module::factory()->for($system)->create();
    $existing = Subscription::factory()->for($user)->for($existingModule)->create(['editor' => false]);

    resolve(ProvisionMembership::class)->execute($user, $system, modules: [$existingModule, $newModule], editor: true);

    $new = Subscription::query()
        ->where('user_id', $user->id)
        ->where('module_id', $newModule->id)
        ->firstOrFail();

    expect($existing->fresh()?->editor)->toBeFalse()
        ->and($new->editor)->toBeTrue()
        ->and(Membership::query()->where('user_id', $user->id)->where('system_id', $system->id)->count())->toBe(1);
});

// ── MembershipConfig ──────────────────────────────────────────────────────────

test('MembershipConfig::fromArray applies defaults and filters malformed legacy data', function (): void {
    $defaults = MembershipConfig::fromArray([]);

    expect($defaults->bookmarks)->toBe([])
        ->and($defaults->sop)->toBe(['hidden_topics' => []])
        ->and($defaults->terrainChart)->toBe(['pto' => false, 'dto' => false, 'bookmarks' => []])
        ->and($defaults->quickslots)->toBe([])
        ->and($defaults->selectedModuleId)->toBeNull();

    $validDraft = ['type' => 'rule', 'id' => 'abc123', 'mode' => 'draft', 'label' => 'Draft rule', 'sublabel' => '1.1'];
    $validNullSublabel = ['type' => 'rule', 'id' => 'def456', 'mode' => 'release', 'label' => 'Release rule', 'sublabel' => null];

    $config = MembershipConfig::fromArray([
        'bookmarks' => [
            $validDraft,
            $validNullSublabel,
            ['type' => 123, 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule', 'sublabel' => null],
            ['type' => 'rule', 'id' => 123, 'mode' => 'release', 'label' => 'Rule', 'sublabel' => null],
            ['type' => 'table', 'id' => 'table-1', 'mode' => 'release', 'label' => 'Firepower Table', 'sublabel' => null],
            ['type' => 'rule', 'id' => 'abc123', 'mode' => 'invalid', 'label' => 'Rule', 'sublabel' => null],
            ['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 123, 'sublabel' => null],
            ['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule'],
            ['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule', 'sublabel' => 123],
            'not-an-array',
        ],
        'sop' => ['hidden_topics' => ['tag-a', 123, null, 'tag-b']],
        'terrain_chart' => ['pto' => 'yes', 'dto' => 1, 'bookmarks' => ['b-woods', 7, null]],
        'selected_module_id' => 123,
    ]);

    expect($config->bookmarks)->toBe([$validDraft, $validNullSublabel])
        ->and($config->sop)->toBe(['hidden_topics' => ['tag-a', 'tag-b']])
        ->and($config->terrainChart)->toBe([
            'pto' => false,
            'dto' => false,
            'bookmarks' => ['b-woods'],
        ])
        ->and($config->selectedModuleId)->toBeNull();

    $malformedNested = MembershipConfig::fromArray([
        'sop' => 'not-an-object',
        'terrain_chart' => 'not-an-object',
    ]);

    expect($malformedNested->sop)->toBe(['hidden_topics' => []])
        ->and($malformedNested->terrainChart)->toBe(['pto' => false, 'dto' => false, 'bookmarks' => []]);

    $malformedTopics = MembershipConfig::fromArray([
        'sop' => ['hidden_topics' => 'night'],
        'terrain_chart' => ['pto' => true, 'dto' => true, 'bookmarks' => 'b-woods'],
    ]);

    expect($malformedTopics->sop)->toBe(['hidden_topics' => []])
        ->and($malformedTopics->terrainChart)->toBe(['pto' => true, 'dto' => true, 'bookmarks' => []]);
});

test('MembershipConfig::fromArray normalizes quickslot bindings and serializes them as a JSON object', function (): void {
    $toolBinding = ['type' => 'tool', 'target' => 'tables'];
    $tableBinding = ['type' => 'table', 'target' => 'ambush'];
    $config = MembershipConfig::fromArray([
        'quickslots' => [
            '0' => $toolBinding,
            '9' => $tableBinding,
            '2' => ['type' => 'rule', 'target' => 'tables'],
            '3' => ['type' => 'tool', 'target' => 123],
            '4' => ['type' => 'tool', 'target' => ''],
            '5' => ['type' => 'tool', 'target' => str_repeat('a', 256)],
            '6' => 'not-an-array',
            '10' => ['type' => 'tool', 'target' => 'sop'],
            'x' => ['type' => 'tool', 'target' => 'sop'],
        ],
    ]);

    expect($config->quickslots)->toBe([
        0 => $toolBinding,
        9 => $tableBinding,
    ])
        ->and($config->toArray()['quickslots'])->toBe([
            0 => $toolBinding,
            9 => $tableBinding,
        ])
        ->and(json_encode($config->toJsonArray()))->toContain('"quickslots":{"0":');

    $objectConfig = MembershipConfig::fromArray([
        'quickslots' => (object) ['2' => $toolBinding],
    ]);

    expect($objectConfig->quickslots)->toBe([2 => $toolBinding]);

    $malformed = MembershipConfig::fromArray(['quickslots' => 'invalid']);

    expect($malformed->quickslots)->toBe([])
        ->and(json_encode($malformed->toJsonArray()))->toContain('"quickslots":{}');
});
