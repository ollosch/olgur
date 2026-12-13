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
