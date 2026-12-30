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

test('a membership can be created with factory defaults', function (): void {
    $membership = Membership::factory()->create();

    expect($membership->id)->toBeString()
        ->and($membership->user_id)->toBeString()
        ->and($membership->system_id)->toBeString()
        ->and($membership->admin)->toBeFalse();
});

test('membership uses ulid primary key', function (): void {
    $membership = Membership::factory()->create();

    expect($membership->id)->toBeString()->toHaveLength(26);
});

test('membership admin is cast to boolean', function (): void {
    $membership = Membership::factory()->admin()->create();

    expect($membership->admin)->toBeBool()->toBeTrue();
});

test('membership belongs to a user', function (): void {
    $user = User::factory()->create();
    $membership = Membership::factory()->for($user)->create();

    expect($membership->user->id)->toBe($user->id);
});

test('membership belongs to a system', function (): void {
    $system = System::factory()->create();
    $membership = Membership::factory()->for($system)->create();

    expect($membership->system->id)->toBe($system->id);
});

test('a user can only be a member of a system once', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();

    expect(fn () => Membership::factory()->for($user)->for($system)->create())
        ->toThrow(QueryException::class);
});

test('same user can be a member of multiple systems', function (): void {
    $user = User::factory()->create();
    $membershipA = Membership::factory()->for($user)->create();
    $membershipB = Membership::factory()->for($user)->create();

    expect($membershipA->exists)->toBeTrue()
        ->and($membershipB->exists)->toBeTrue()
        ->and($membershipA->system_id)->not->toBe($membershipB->system_id);
});

test('user has many memberships', function (): void {
    $user = User::factory()->create();
    Membership::factory()->for($user)->count(3)->create();

    expect($user->memberships)->toHaveCount(3);
});

test('system has many memberships', function (): void {
    $system = System::factory()->create();
    Membership::factory()->for($system)->count(2)->create();

    expect($system->memberships)->toHaveCount(2)
        ->and($system->memberships->first())->toBeInstanceOf(Membership::class);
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
    $module = Module::factory()->for($system)->create();

    resolve(ProvisionMembership::class)->execute($user, $system, modules: [$module], editor: true);

    $subscription = Subscription::query()
        ->where('user_id', $user->id)
        ->where('module_id', $module->id)
        ->firstOrFail();

    expect($subscription->editor)->toBeTrue();
});

// ── MembershipConfig ──────────────────────────────────────────────────────────

test('membership config is cast to MembershipConfig instance', function (): void {
    $membership = Membership::factory()->create([
        'config' => [
            'bookmarks' => [],
            'sop' => ['hidden_topics' => ['tag-a']],
            'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        ],
    ]);

    $fresh = $membership->fresh();
    expect($fresh?->config)->toBeInstanceOf(MembershipConfig::class)
        ->and($fresh?->config?->bookmarks)->toBe([])
        ->and($fresh?->config?->sop)->toBe(['hidden_topics' => ['tag-a']])
        ->and($fresh?->config?->terrainChart)->toBe([
            'pto' => true,
            'dto' => false,
            'bookmarks' => ['b-woods'],
        ]);
});

test('MembershipConfig::fromArray uses defaults for missing keys', function (): void {
    $config = MembershipConfig::fromArray([]);

    expect($config->bookmarks)->toBe([])
        ->and($config->sop)->toBe(['hidden_topics' => []])
        ->and($config->terrainChart)->toBe(['pto' => false, 'dto' => false, 'bookmarks' => []])
        ->and($config->selectedModuleId)->toBeNull();
});

test('MembershipConfig::fromArray filters malformed and legacy bookmarks', function (): void {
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
    ]);

    expect($config->bookmarks)->toBe([$validDraft, $validNullSublabel]);
});

test('MembershipConfig::fromArray filters non-string SOP hidden topics', function (): void {
    $config = MembershipConfig::fromArray([
        'sop' => ['hidden_topics' => ['tag-a', 123, null, 'tag-b']],
    ]);

    expect($config->sop)->toBe(['hidden_topics' => ['tag-a', 'tag-b']]);
});

test('MembershipConfig::fromArray tolerates malformed nested tool config', function (): void {
    $config = MembershipConfig::fromArray([
        'sop' => 'not-an-object',
        'terrain_chart' => ['pto' => 'yes', 'dto' => 1, 'bookmarks' => ['b-woods', 7, null]],
    ]);

    expect($config->sop)->toBe(['hidden_topics' => []])
        ->and($config->terrainChart)->toBe([
            'pto' => false,
            'dto' => false,
            'bookmarks' => ['b-woods'],
        ]);

    $malformed = MembershipConfig::fromArray([
        'sop' => ['hidden_topics' => 'night'],
        'terrain_chart' => 'not-an-object',
    ]);

    expect($malformed->sop)->toBe(['hidden_topics' => []])
        ->and($malformed->terrainChart)->toBe(['pto' => false, 'dto' => false, 'bookmarks' => []]);
});

test('MembershipConfig::fromArray preserves terrain chart preferences', function (): void {
    $config = MembershipConfig::fromArray([
        'terrain_chart' => [
            'pto' => true,
            'dto' => true,
            'bookmarks' => ['b-woods', 'g-cave'],
        ],
    ]);

    expect($config->terrainChart)->toBe([
        'pto' => true,
        'dto' => true,
        'bookmarks' => ['b-woods', 'g-cave'],
    ]);
});

test('MembershipConfig::toArray serialises to the expected shape', function (): void {
    $config = MembershipConfig::fromArray([
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
        'sop' => ['hidden_topics' => ['tag-a']],
        'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
    ]);

    expect($config->toArray())->toBe([
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123', 'mode' => 'release', 'label' => 'Rule 1', 'sublabel' => '1.1']],
        'sop' => ['hidden_topics' => ['tag-a']],
        'terrain_chart' => ['pto' => true, 'dto' => false, 'bookmarks' => ['b-woods']],
        'selected_module_id' => null,
    ]);
});

test('MembershipConfig round-trips SOP hidden topics', function (): void {
    $config = MembershipConfig::fromArray([
        'sop' => ['hidden_topics' => ['topic-alpha']],
    ]);
    $roundTripped = MembershipConfig::fromArray($config->toArray());

    expect($roundTripped->sop)->toBe(['hidden_topics' => ['topic-alpha']]);
});

test('MembershipConfig round-trips terrain chart preferences', function (): void {
    $config = MembershipConfig::fromArray([
        'terrain_chart' => [
            'pto' => true,
            'dto' => true,
            'bookmarks' => ['b-woods', 'f-sand'],
        ],
    ]);
    $roundTripped = MembershipConfig::fromArray($config->toArray());

    expect($roundTripped->terrainChart)->toBe([
        'pto' => true,
        'dto' => true,
        'bookmarks' => ['b-woods', 'f-sand'],
    ]);
});

test('MembershipConfig round-trips selected_module_id', function (): void {
    $id = 'abcdefghijklmnopqrstuvwxyz';
    $config = MembershipConfig::fromArray(['selected_module_id' => $id]);

    expect($config->selectedModuleId)->toBe($id)
        ->and($config->toArray()['selected_module_id'])->toBe($id);
});

test('MembershipConfig::fromArray ignores non-string selected_module_id', function (): void {
    $config = MembershipConfig::fromArray(['selected_module_id' => 123]);

    expect($config->selectedModuleId)->toBeNull();
});
