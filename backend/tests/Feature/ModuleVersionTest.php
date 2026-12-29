<?php

declare(strict_types=1);

use App\Actions\PublishModuleVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\System;
use App\Models\User;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

test('a module_version can be created with factory defaults', function (): void {
    $moduleVersion = ModuleVersion::factory()->create();

    expect($moduleVersion->id)->toBeString()
        ->and($moduleVersion->module_id)->toBeString()
        ->and($moduleVersion->released_by)->toBeNull()
        ->and($moduleVersion->version_string)->toBeString()
        ->and($moduleVersion->released_at)->toBeNull();
});

test('module_version uses ulid primary key', function (): void {
    $moduleVersion = ModuleVersion::factory()->create();

    expect($moduleVersion->id)->toBeString()->toHaveLength(26);
});

test('released state sets released_at', function (): void {
    $moduleVersion = ModuleVersion::factory()->released()->create();

    expect($moduleVersion->released_at)->not->toBeNull();
});

test('released state sets released_by user', function (): void {
    $moduleVersion = ModuleVersion::factory()->released()->create();

    expect($moduleVersion->released_by)->toBeString()->toHaveLength(26);
});

test('module_version belongs to a module', function (): void {
    $module = Module::factory()->create();
    $moduleVersion = ModuleVersion::factory()->for($module)->create();

    expect($moduleVersion->module->id)->toBe($module->id);
});

test('module_version belongs to a user via released_by', function (): void {
    $user = User::factory()->create();
    $moduleVersion = ModuleVersion::factory()->released()->create(['released_by' => $user->id]);

    expect($moduleVersion->releasedBy->id)->toBe($user->id);
});

test('module has many module_versions', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->for($module)->count(3)->create();

    expect($module->versions)->toHaveCount(3)
        ->and($module->versions->first())->toBeInstanceOf(ModuleVersion::class);
});

test('publishing rejects a stale draft revision without creating a version', function (): void {
    $module = Module::factory()->create();
    $user = User::factory()->create();

    expect(fn () => resolve(PublishModuleVersion::class)->execute(
        $module,
        $user,
        '1.0.0',
        'Stale release.',
        4,
        [],
    ))->toThrow(HttpException::class);

    expect(ModuleVersion::query()->where('module_id', $module->id)->count())->toBe(0);
});

test('publishing snapshots large rule and index trees with remapped parent ids', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $now = now();

    /** @var list<string> $ruleIds */
    $ruleIds = [];
    /** @var list<array<string, mixed>> $ruleRows */
    $ruleRows = [];
    $parentRuleId = null;

    for ($index = 0; $index < 1005; $index++) {
        $ruleId = Str::lower((string) Str::ulid());
        $ruleIds[] = $ruleId;
        $ruleRows[] = [
            'id' => $ruleId,
            'module_id' => $module->id,
            'parent_id' => $parentRuleId,
            'number' => 'R.'.$index,
            'title' => 'Rule '.$index,
            'content' => 'Content '.$index,
            'sort_order' => $index,
            'created_at' => $now,
            'updated_at' => $now,
        ];
        $parentRuleId = $ruleId;
    }

    foreach (array_chunk($ruleRows, 500) as $chunk) {
        Rule::query()->insert($chunk);
    }

    /** @var list<string> $indexEntryIds */
    $indexEntryIds = [];
    /** @var list<array<string, mixed>> $indexEntryRows */
    $indexEntryRows = [];
    $parentIndexEntryId = null;

    for ($index = 0; $index < 1005; $index++) {
        $indexEntryId = Str::lower((string) Str::ulid());
        $indexEntryIds[] = $indexEntryId;
        $indexEntryRows[] = [
            'id' => $indexEntryId,
            'module_id' => $module->id,
            'parent_id' => $parentIndexEntryId,
            'term' => 'Term '.$index,
            'definition' => 'Definition '.$index,
            'notes' => '',
            'relations' => json_encode([]),
            'created_at' => $now,
            'updated_at' => $now,
        ];
        $parentIndexEntryId = $indexEntryId;
    }

    foreach (array_chunk($indexEntryRows, 500) as $chunk) {
        IndexEntry::query()->insert($chunk);
    }

    $version = resolve(PublishModuleVersion::class)->execute($module, $user, '1.0.0', '', 0, []);

    $ruleSnapshots = RuleVersion::query()
        ->where('module_version_id', $version->id)
        ->get()
        ->keyBy('rule_id');

    expect($ruleSnapshots)->toHaveCount(1005);

    /** @var array<string, string|null> $expectedRuleParents */
    $expectedRuleParents = [];
    foreach ($ruleIds as $position => $ruleId) {
        $expectedRuleParents[$ruleId] = $position === 0
            ? null
            : $ruleSnapshots[$ruleIds[$position - 1]]->id;
    }

    /** @var array<string, string|null> $actualRuleParents */
    $actualRuleParents = $ruleSnapshots
        ->mapWithKeys(fn (RuleVersion $snapshot): array => [(string) $snapshot->rule_id => $snapshot->parent_id])
        ->all();

    ksort($expectedRuleParents);
    ksort($actualRuleParents);

    expect($actualRuleParents)->toBe($expectedRuleParents);

    $indexSnapshots = IndexEntryVersion::query()
        ->where('module_version_id', $version->id)
        ->get()
        ->keyBy('index_entry_id');

    expect($indexSnapshots)->toHaveCount(1005);

    /** @var array<string, string|null> $expectedIndexParents */
    $expectedIndexParents = [];
    foreach ($indexEntryIds as $position => $indexEntryId) {
        $expectedIndexParents[$indexEntryId] = $position === 0
            ? null
            : $indexSnapshots[$indexEntryIds[$position - 1]]->id;
    }

    /** @var array<string, string|null> $actualIndexParents */
    $actualIndexParents = $indexSnapshots
        ->mapWithKeys(fn (IndexEntryVersion $snapshot): array => [(string) $snapshot->index_entry_id => $snapshot->parent_id])
        ->all();

    ksort($expectedIndexParents);
    ksort($actualIndexParents);

    expect($actualIndexParents)->toBe($expectedIndexParents);
});

test('deleting a module cascades to its module_versions', function (): void {
    $module = Module::factory()->create();
    $moduleVersion = ModuleVersion::factory()->for($module)->create();

    $module->delete();

    expect(ModuleVersion::query()->find($moduleVersion->id))->toBeNull();
});
