<?php

declare(strict_types=1);

use App\Actions\ApplyModuleVersionBackEdit;
use App\Enums\ContentEntityType;
use App\Models\GameDatumVersion;
use App\Models\IndexEntryVersion;
use App\Models\Membership;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\RuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;

function amendUrl(System $system, Module $module, ModuleVersion $version): string
{
    return sprintf('/api/systems/%s/modules/%s/versions/%s/amend', $system->id, $module->id, $version->id);
}

function backEditContentUrl(System $system, Module $module, ModuleVersion $version, string $kind): string
{
    return sprintf('/api/systems/%s/modules/%s/versions/%s/%s', $system->id, $module->id, $version->id, $kind);
}

function backEditContentCacheKey(string $versionId, int $revision, string $kind): string
{
    return sprintf('version-content:%s:%d:%s', $versionId, $revision, $kind);
}

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('amend: unauthenticated requests are rejected', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    patchJson(amendUrl($system, $module, $version), [])->assertUnauthorized();
});

// ── happy path ───────────────────────────────────────────────────────────────

test('amend applies a rule back-edit and increments revision', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    $ruleVersion = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Original content.',
    ]);

    actingAs($user);

    $response = patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Corrected content.'],
    ])->assertSuccessful();

    $response->assertJsonPath('data.revision', 1);

    expect($ruleVersion->fresh()->content)->toBe('Corrected content.')
        ->and($version->fresh()->revision)->toBe(1);
});

test('amend applies an index entry back-edit', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $entry = IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'definition' => 'Old definition.',
        'notes' => 'Old notes.',
        'relations' => ['rule_refs' => ['1.1']],
    ]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['definition' => 'New definition.', 'notes' => 'New notes.'],
    ])->assertSuccessful();

    expect($entry->fresh()->definition)->toBe('New definition.')
        ->and($entry->fresh()->notes)->toBe('New notes.')
        ->and($version->fresh()->revision)->toBe(1);
});

test('amend preserves an index entry references field', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $entry = IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'relations' => ['rule_refs' => ['1.1']],
    ]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => [
            'definition' => 'Corrected definition.',
        ],
    ])->assertSuccessful();

    expect($entry->fresh()->definition)->toBe('Corrected definition.')
        ->and($entry->fresh()->relations)->toBe(['rule_refs' => ['1.1']]);
});

test('amend applies a game datum back-edit', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $gameDatum = GameDatumVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => ['old' => true],
    ]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'game_datum',
        'entity_id' => $gameDatum->id,
        'expected_revision' => 0,
        'content' => ['content' => ['new' => true]],
    ])->assertSuccessful();

    expect($gameDatum->fresh()->content)->toBe(['new' => true])
        ->and($version->fresh()->revision)->toBe(1);
});

test('amend leaves the version string unchanged', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['version_string' => '1.4']);
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Fixed.'],
    ])->assertSuccessful();

    expect($version->fresh()->version_string)->toBe('1.4')
        ->and($version->fresh()->revision)->toBe(1);
});

test('action applies only descriptor-declared fields with matching types', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    $ruleVersion = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Original content.',
    ]);
    $entry = IndexEntryVersion::factory()->create([
        'module_version_id' => $version->id,
        'definition' => 'Original definition.',
        'notes' => 'Original notes.',
    ]);
    $action = resolve(ApplyModuleVersionBackEdit::class);

    $updated = $action->execute($module, $version, ContentEntityType::Rule, $ruleVersion->id, 0, [
        'content' => 'Corrected content.',
        'title' => 'Not editable',
        'relations' => ['rule_refs' => []],
    ]);

    expect($updated->revision)->toBe(1)
        ->and($ruleVersion->fresh()->content)->toBe('Corrected content.')
        ->and($ruleVersion->fresh()->title)->not->toBe('Not editable');

    $updated = $action->execute($module, $updated, ContentEntityType::IndexEntry, $entry->id, 1, [
        'definition' => 'Corrected definition.',
        'notes' => ['not-a-string'],
    ]);

    expect($updated->revision)->toBe(2)
        ->and($entry->fresh()->definition)->toBe('Corrected definition.')
        ->and($entry->fresh()->notes)->toBe('Original notes.');
});

// ── optimistic concurrency ───────────────────────────────────────────────────

test('amend rejects a stale expected revision without changing content', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 3]);
    $ruleVersion = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Original.',
    ]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 2,
        'content' => ['content' => 'Should not apply.'],
    ])->assertConflict();

    expect($ruleVersion->fresh()->content)->toBe('Original.')
        ->and($version->fresh()->revision)->toBe(3);
});

test('amend rejects a non-latest version', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $older = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'version_string' => '1.0.0',
        'released_at' => now()->subDay(),
    ]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'version_string' => '2.0.0',
        'released_at' => now(),
    ]);
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $older->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $older), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Should not apply.'],
    ])->assertConflict();

    expect($older->fresh()->revision)->toBe(0);
});

test('amend uses created_at then id tie-breakers for equal released_at', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $releasedAt = '2026-01-01 12:00:00';
    $createdEarlier = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 10:00:00',
    ]);
    $createdLater = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '2.0.0',
        'released_at' => $releasedAt,
        'created_at' => '2026-01-01 11:00:00',
    ]);
    $olderRule = RuleVersion::factory()->create(['module_version_id' => $createdEarlier->id]);
    $latestRule = RuleVersion::factory()->create(['module_version_id' => $createdLater->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $createdEarlier), [
        'entity_type' => 'rule',
        'entity_id' => $olderRule->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Should not apply.'],
    ])->assertConflict();

    patchJson(amendUrl($system, $module, $createdLater), [
        'entity_type' => 'rule',
        'entity_id' => $latestRule->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Applied.'],
    ])->assertSuccessful();
});

test('amend breaks equal released_at and created_at ties by id', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $releasedAt = '2026-01-01 12:00:00';
    $lowerId = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAA',
        'version_string' => '1.0.0',
        'released_at' => $releasedAt,
        'created_at' => $releasedAt,
    ]);
    $higherId = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'id' => '01ARZ3NDEKTSV4RRFFQ69G5FAM',
        'version_string' => '2.0.0',
        'released_at' => $releasedAt,
        'created_at' => $releasedAt,
    ]);
    $lowerRule = RuleVersion::factory()->create(['module_version_id' => $lowerId->id]);
    $higherRule = RuleVersion::factory()->create(['module_version_id' => $higherId->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $lowerId), [
        'entity_type' => 'rule',
        'entity_id' => $lowerRule->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Should not apply.'],
    ])->assertConflict();

    patchJson(amendUrl($system, $module, $higherId), [
        'entity_type' => 'rule',
        'entity_id' => $higherRule->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Applied.'],
    ])->assertSuccessful();
});

// ── validation ───────────────────────────────────────────────────────────────

test('amend returns 422 for an invalid entity_type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'invalid',
        'entity_id' => 'some-id',
        'expected_revision' => 0,
        'content' => ['content' => 'x'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_type']);
});

test('amend returns 422 when required fields are missing', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['entity_type', 'entity_id', 'expected_revision', 'content']);
});

test('amend rejects content without an editable field', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);
    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['title' => 'Not editable'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    expect($version->fresh()->revision)->toBe(0);
});

test('amend rejects unknown content keys for every entity type', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);
    $entry = IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    $gameDatum = GameDatumVersion::factory()->create(['module_version_id' => $version->id]);
    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Corrected.', 'title' => 'Unknown'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['definition' => 'Corrected.', 'relations' => ['rule_refs' => ['9.9']]],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'game_datum',
        'entity_id' => $gameDatum->id,
        'expected_revision' => 0,
        'content' => ['content' => ['new' => true], 'extra' => 'Unknown'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    expect($version->fresh()->revision)->toBe(0);
});

test('amend rejects non-string and wrong-shaped content values', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);
    $entry = IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    $gameDatum = GameDatumVersion::factory()->create(['module_version_id' => $version->id]);
    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 123],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.content']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['definition' => 123],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.definition']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['notes' => ['not-a-string']],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.notes']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'game_datum',
        'entity_id' => $gameDatum->id,
        'expected_revision' => 0,
        'content' => ['content' => 'not-an-array'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.content']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => 'not-an-array',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    expect($version->fresh()->revision)->toBe(0);
});

test('amend requires at least one editable index entry field', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $entry = IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => [],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content']);

    expect($version->fresh()->revision)->toBe(0);
});

test('amend rejects oversized content strings without a database exception', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);
    $entry = IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => str_repeat('a', 65536)],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.content']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['definition' => str_repeat('a', 65536)],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.definition']);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'index_entry',
        'entity_id' => $entry->id,
        'expected_revision' => 0,
        'content' => ['notes' => str_repeat('a', 65536)],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['content.notes']);

    expect($version->fresh()->revision)->toBe(0);
});

test('amend returns 404 for an entity_id not belonging to the version', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => 'nonexistent-id',
        'expected_revision' => 0,
        'content' => ['content' => 'x'],
    ])->assertNotFound();
});

// ── authorization ────────────────────────────────────────────────────────────

test('regular user cannot amend', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => 'any-id',
        'expected_revision' => 0,
        'content' => ['content' => 'x'],
    ])->assertForbidden();
});

test('module subscriber cannot amend', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => 'any-id',
        'expected_revision' => 0,
        'content' => ['content' => 'x'],
    ])->assertForbidden();
});

test('module editor can amend', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Fixed.'],
    ])->assertSuccessful();
});

test('system admin can amend', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->admin()->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    $ruleVersion = RuleVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Fixed.'],
    ])->assertSuccessful();
});

// ── cache invalidation ───────────────────────────────────────────────────────

test('successful back-edit forgets superseded revision content cache keys only', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $otherVersion = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'revision' => 0,
        'released_at' => now()->subDay(),
    ]);
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create([
        'revision' => 0,
        'released_at' => now(),
    ]);
    $ruleVersion = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Original content.',
    ]);
    IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    GameDatumVersion::factory()->create(['module_version_id' => $version->id]);
    RuleVersion::factory()->create(['module_version_id' => $otherVersion->id]);

    actingAs($user);

    foreach (['rules', 'index', 'game-data'] as $kind) {
        getJson(backEditContentUrl($system, $module, $version, $kind))->assertSuccessful();
    }

    getJson(backEditContentUrl($system, $module, $otherVersion, 'rules'))->assertSuccessful();

    expect(Cache::has(backEditContentCacheKey($version->id, 0, 'rules')))->toBeTrue()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'index')))->toBeTrue()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'game-data')))->toBeTrue()
        ->and(Cache::has(backEditContentCacheKey($otherVersion->id, 0, 'rules')))->toBeTrue();

    patchJson(amendUrl($system, $module, $version), [
        'entity_type' => 'rule',
        'entity_id' => $ruleVersion->id,
        'expected_revision' => 0,
        'content' => ['content' => 'Corrected content.'],
    ])->assertSuccessful();

    expect(Cache::has(backEditContentCacheKey($version->id, 0, 'rules')))->toBeFalse()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'index')))->toBeFalse()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'game-data')))->toBeFalse()
        ->and(Cache::has(backEditContentCacheKey($otherVersion->id, 0, 'rules')))->toBeTrue();

    getJson(backEditContentUrl($system, $module, $version->fresh(), 'rules'))
        ->assertSuccessful()
        ->assertJsonFragment(['content' => 'Corrected content.']);

    expect(Cache::has(backEditContentCacheKey($version->id, 1, 'rules')))->toBeTrue();
});

test('rolled-back back-edit does not forget superseded revision cache keys', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $version = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create(['revision' => 0]);
    $ruleVersion = RuleVersion::factory()->create([
        'module_version_id' => $version->id,
        'content' => 'Original content.',
    ]);
    IndexEntryVersion::factory()->create(['module_version_id' => $version->id]);
    GameDatumVersion::factory()->create(['module_version_id' => $version->id]);

    actingAs($user);

    foreach (['rules', 'index', 'game-data'] as $kind) {
        getJson(backEditContentUrl($system, $module, $version, $kind))->assertSuccessful();
    }

    ModuleVersion::updated(function (): void {
        throw new RuntimeException('Simulated failure after revision increment.');
    });

    expect(fn (): ModuleVersion => resolve(ApplyModuleVersionBackEdit::class)->execute(
        $module,
        $version,
        ContentEntityType::Rule,
        $ruleVersion->id,
        0,
        ['content' => 'Should roll back.'],
    ))->toThrow(RuntimeException::class, 'Simulated failure after revision increment.');

    expect($version->fresh()->revision)->toBe(0)
        ->and($ruleVersion->fresh()->content)->toBe('Original content.')
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'rules')))->toBeTrue()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'index')))->toBeTrue()
        ->and(Cache::has(backEditContentCacheKey($version->id, 0, 'game-data')))->toBeTrue();
});
