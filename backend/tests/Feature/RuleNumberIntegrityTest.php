<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\System;
use App\Services\RuleNumberIntegrity;

test('duplicate detection returns no conflicts for a system without modules', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();

    expect(resolve(RuleNumberIntegrity::class)->duplicateNumbersForSystem($system))->toBe([]);
});

test('cross-module duplicate lookup returns false when the module has no siblings', function (): void {
    $system = System::factory()->withGlobalRuleNumbers()->create();
    $module = Module::factory()->for($system)->create();

    expect(
        resolve(RuleNumberIntegrity::class)->hasCrossModuleDuplicate($system, $module, 'A.1'),
    )->toBeFalse();
});
