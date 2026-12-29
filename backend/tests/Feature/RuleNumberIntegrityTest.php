<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Services\RuleNumberIntegrity;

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
