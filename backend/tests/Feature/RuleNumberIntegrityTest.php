<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\System;
use App\Services\RuleNumberIntegrity;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

test('duplicate detection returns no conflicts for a system without modules', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();

    expect(resolve(RuleNumberIntegrity::class)->duplicateNumbersForSystem($system))->toBe([]);
});

test('duplicate detection groups case-insensitive numbers across modules', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $first = Module::factory()->for($system)->create();
    $second = Module::factory()->for($system)->create();

    Rule::factory()->for($first)->create(['number' => 'A.1']);
    Rule::factory()->for($second)->create(['number' => 'a.1']);

    $duplicates = resolve(RuleNumberIntegrity::class)->duplicateNumbersForSystem($system);

    expect($duplicates)->toHaveCount(1);
    expect(mb_strtolower($duplicates[0]))->toBe('a.1');
});

test('cross-module duplicate lookup returns false when the module has no siblings', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();

    expect(
        resolve(RuleNumberIntegrity::class)->hasCrossModuleDuplicate($system, $module, 'A.1'),
    )->toBeFalse();
});

test('cross-module duplicate lookup follows global-number configuration and case-insensitive collation', function (): void {
    $globalSystem = System::factory()->withGlobalRuleNumbers()->create();
    $globalModule = Module::factory()->for($globalSystem)->create();
    $globalSibling = Module::factory()->for($globalSystem)->create();
    Rule::factory()->for($globalSibling)->create(['number' => 'A.1']);
    Rule::factory()->for($globalModule)->create(['number' => 'C.1']);

    $integrity = resolve(RuleNumberIntegrity::class);

    expect($integrity->hasCrossModuleDuplicate($globalSystem, $globalModule, 'a.1'))->toBeTrue()
        ->and($integrity->hasCrossModuleDuplicate($globalSystem, $globalModule, 'C.1'))->toBeFalse();

    $localSystem = System::factory()->withoutGlobalRuleNumbers()->create();
    $localModule = Module::factory()->for($localSystem)->create();
    $localSibling = Module::factory()->for($localSystem)->create();
    Rule::factory()->for($localSibling)->create(['number' => 'A.1']);

    expect($integrity->hasCrossModuleDuplicate($localSystem, $localModule, 'A.1'))->toBeFalse();
});

test('same-module duplicate lookup matches collation and ignores the updated rule', function (): void {
    $system = System::factory()->withoutGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $other = Module::factory()->for($system)->create();
    $rule = Rule::factory()->for($module)->create(['number' => 'A.1']);
    Rule::factory()->for($other)->create(['number' => 'B.1']);

    $integrity = resolve(RuleNumberIntegrity::class);

    expect($integrity->hasSameModuleDuplicate($module, 'a.1'))->toBeTrue()
        ->and($integrity->hasSameModuleDuplicate($module, 'a.1', $rule))->toBeFalse()
        ->and($integrity->hasSameModuleDuplicate($module, 'B.1'))->toBeFalse()
        ->and($integrity->hasSameModuleDuplicate($other, 'A.1'))->toBeFalse();
});

test('latest release conflicts use global numbers, latest sibling release, and collation', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $sibling = Module::factory()->for($system)->create();

    $ownVersion = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $ownVersion->id,
        'number' => 'OWN.1',
    ]);

    $superseded = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create(['released_at' => now()->subDay()]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $superseded->id,
        'number' => 'OLD.1',
    ]);

    $latest = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create(['released_at' => now()]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $latest->id,
        'number' => 'A.1',
    ]);

    $integrity = resolve(RuleNumberIntegrity::class);

    expect($integrity->conflictsWithLatestReleases($module, ['a.1', 'own.1', 'OLD.1', 'missing.1']))
        ->toBe(['A.1'])
        ->and($integrity->conflictsWithLatestReleases($module, []))->toBe([]);

    $localSystem = System::factory()->withoutGlobalRuleNumbers()->create();
    $localModule = Module::factory()->for($localSystem)->create();
    $localSibling = Module::factory()->for($localSystem)->create();
    $localVersion = ModuleVersion::factory()->state(['module_id' => $localSibling->id])->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $localVersion->id,
        'number' => '1.1',
    ]);

    expect($integrity->conflictsWithLatestReleases($localModule, ['1.1']))->toBe([]);

    $noSiblingSystem = System::factory()->withGlobalRuleNumbers()->create();
    $noSiblingModule = Module::factory()->for($noSiblingSystem)->create();

    expect($integrity->conflictsWithLatestReleases($noSiblingModule, ['1.1']))->toBe([]);
});

test('latest release conflicts break ties by release time then created time then id', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $sibling = Module::factory()->for($system)->create();
    $releasedAt = now()->subHour();

    $first = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create(['released_at' => $releasedAt]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $first->id,
        'number' => 'OLD.1',
    ]);

    $second = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create(['released_at' => $releasedAt]);
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $second->id,
        'number' => 'LATEST.1',
    ]);

    $integrity = resolve(RuleNumberIntegrity::class);

    expect($integrity->conflictsWithLatestReleases($module, ['OLD.1', 'LATEST.1']))
        ->toBe(['LATEST.1']);
});

test('latest release conflict query count stays flat as sibling modules grow', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();
    $sibling = Module::factory()->for($system)->create();
    $siblingVersion = ModuleVersion::factory()->state(['module_id' => $sibling->id])->released()->create();
    RuleVersion::factory()->create([
        'rule_id' => null,
        'module_version_id' => $siblingVersion->id,
        'number' => 'A.1',
    ]);
    $integrity = resolve(RuleNumberIntegrity::class);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    $smallConflicts = $integrity->conflictsWithLatestReleases($module, ['A.1']);
    $smallCount = count($queries);

    foreach (range(1, 4) as $index) {
        $extraSibling = Module::factory()->for($system)->create();
        $extraVersion = ModuleVersion::factory()->state(['module_id' => $extraSibling->id])->released()->create();
        RuleVersion::factory()->create([
            'rule_id' => null,
            'module_version_id' => $extraVersion->id,
            'number' => 'B.'.$index,
        ]);
    }

    $queries = [];
    $largeConflicts = $integrity->conflictsWithLatestReleases($module, ['A.1', 'B.1']);
    $largeCount = count($queries);

    expect($smallConflicts)->toBe(['A.1'])
        ->and($largeConflicts)->toEqualCanonicalizing(['A.1', 'B.1'])
        ->and($largeCount)->toBe($smallCount);
});
