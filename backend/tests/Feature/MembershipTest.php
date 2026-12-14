<?php

declare(strict_types=1);

use App\Data\MembershipConfig;
use App\Models\Membership;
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

// ── MembershipConfig ──────────────────────────────────────────────────────────

test('membership config is cast to MembershipConfig instance', function (): void {
    $membership = Membership::factory()->create([
        'config' => ['bookmarks' => [], 'ignored_tags' => ['tag-a'], 'sop_nested_lists' => 'popup'],
    ]);

    $fresh = $membership->fresh();
    expect($fresh?->config)->toBeInstanceOf(MembershipConfig::class)
        ->and($fresh?->config?->bookmarks)->toBe([])
        ->and($fresh?->config?->ignoredTags)->toBe(['tag-a'])
        ->and($fresh?->config?->sopNestedLists)->toBe('popup');
});

test('MembershipConfig::fromArray uses defaults for missing keys', function (): void {
    $config = MembershipConfig::fromArray([]);

    expect($config->bookmarks)->toBe([])
        ->and($config->ignoredTags)->toBe([])
        ->and($config->selectedModuleId)->toBeNull()
        ->and($config->sopNestedLists)->toBeNull();
});

test('MembershipConfig::fromArray filters malformed bookmarks', function (): void {
    $config = MembershipConfig::fromArray([
        'bookmarks' => [
            ['type' => 'rule', 'id' => 'abc123'],
            ['type' => 123, 'id' => 'abc123'],
            ['type' => 'rule', 'id' => 123],
            'not-an-array',
        ],
    ]);

    expect($config->bookmarks)->toBe([['type' => 'rule', 'id' => 'abc123']]);
});

test('MembershipConfig::fromArray preserves bookmark mode and labels', function (): void {
    $config = MembershipConfig::fromArray([
        'bookmarks' => [
            ['type' => 'rule', 'id' => 'abc123', 'mode' => 'draft', 'label' => 'Draft rule', 'sublabel' => '1.1'],
            ['type' => 'table', 'id' => 'table-1', 'mode' => 'release', 'label' => 'Firepower Table'],
            ['type' => 'unit', 'id' => 'unit-1', 'mode' => 'invalid'],
        ],
    ]);

    expect($config->bookmarks)->toBe([
        ['type' => 'rule', 'id' => 'abc123', 'mode' => 'draft', 'label' => 'Draft rule', 'sublabel' => '1.1'],
        ['type' => 'table', 'id' => 'table-1', 'mode' => 'release', 'label' => 'Firepower Table'],
        ['type' => 'unit', 'id' => 'unit-1'],
    ]);
});

test('MembershipConfig::fromArray filters non-string ignored tags', function (): void {
    $config = MembershipConfig::fromArray([
        'ignored_tags' => ['tag-a', 123, null, 'tag-b'],
    ]);

    expect($config->ignoredTags)->toBe(['tag-a', 'tag-b']);
});

test('MembershipConfig::fromArray accepts inline and popup sop_nested_lists', function (): void {
    expect(MembershipConfig::fromArray(['sop_nested_lists' => 'inline'])->sopNestedLists)
        ->toBe('inline')
        ->and(MembershipConfig::fromArray(['sop_nested_lists' => 'popup'])->sopNestedLists)
        ->toBe('popup');
});

test('MembershipConfig::fromArray ignores invalid sop_nested_lists values', function (mixed $value): void {
    $config = MembershipConfig::fromArray(['sop_nested_lists' => $value]);

    expect($config->sopNestedLists)->toBeNull();
})->with([
    'missing' => [null],
    'non-string' => [123],
    'invalid string' => ['grid'],
]);

test('MembershipConfig::toArray serialises to the expected shape', function (): void {
    $config = MembershipConfig::fromArray([
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123']],
        'ignored_tags' => ['tag-a'],
        'sop_nested_lists' => 'inline',
    ]);

    expect($config->toArray())->toBe([
        'bookmarks' => [['type' => 'rule', 'id' => 'abc123']],
        'ignored_tags' => ['tag-a'],
        'acronym_popups' => false,
        'selected_module_id' => null,
        'sop_nested_lists' => 'inline',
    ]);
});

test('MembershipConfig round-trips sop_nested_lists and ignored_tags', function (): void {
    $config = MembershipConfig::fromArray([
        'ignored_tags' => ['topic-alpha'],
        'sop_nested_lists' => 'popup',
    ]);
    $roundTripped = MembershipConfig::fromArray($config->toArray());

    expect($roundTripped->ignoredTags)->toBe(['topic-alpha'])
        ->and($roundTripped->sopNestedLists)->toBe('popup')
        ->and($roundTripped->toArray()['sop_nested_lists'])->toBe('popup');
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
