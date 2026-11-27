<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\System;
use App\Services\CoreModuleInvariant;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

test('a system cannot hold two core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    expect(fn () => Module::factory()->for($system)->create(['is_core' => true]))
        ->toThrow(QueryException::class);
});

test('a system can hold many non-core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create();
    Module::factory()->for($system)->create();

    expect($system->modules()->count())->toBe(2);
});

test('backfill gives every system without a core an empty core', function (): void {
    $withModules = System::factory()->create();
    Module::factory()->for($withModules)->create(['slug' => 'expansion']);

    $withoutModules = System::factory()->create();

    $backfilled = (new CoreModuleInvariant())->backfillMissingCores();

    expect($backfilled)->toBe(2);

    $core = $withModules->fresh()->coreModule();

    expect($core)->not->toBeNull()
        ->and($core?->slug)->toBe('core')
        ->and($core?->name)->toBe('Core')
        ->and($core?->is_core)->toBeTrue()
        ->and($core?->sort_order)->toBe(0)
        ->and($core?->description)->toBe('');

    expect($withoutModules->fresh()->coreModule()?->slug)->toBe('core');
});

test('backfill promotes an existing module with the core slug', function (): void {
    $system = System::factory()->create();
    $existing = Module::factory()->for($system)->create([
        'slug' => 'core',
        'name' => 'Renamed Core',
        'is_core' => false,
        'sort_order' => 5,
    ]);

    (new CoreModuleInvariant())->backfillMissingCores();

    $existing->refresh();

    expect($existing->is_core)->toBeTrue()
        ->and($existing->sort_order)->toBe(0)
        ->and($system->modules()->count())->toBe(1);
});

test('backfill leaves systems that already have a core untouched', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    $backfilled = (new CoreModuleInvariant())->backfillMissingCores();

    expect($backfilled)->toBe(0)
        ->and($system->modules()->where('is_core', true)->count())->toBe(1);
});

test('reconcile keeps the core with the lowest sort order', function (): void {
    Schema::table('modules', function (Blueprint $table): void {
        $table->dropUnique(['system_id', 'core_flag']);
    });

    $system = System::factory()->create();
    $keep = Module::factory()->for($system)->create(['is_core' => true, 'sort_order' => 5]);
    $drop = Module::factory()->for($system)->create(['is_core' => true, 'sort_order' => 9]);

    $cleared = (new CoreModuleInvariant())->reconcileMultipleCores();

    expect($cleared)->toBe(1)
        ->and($keep->fresh()->is_core)->toBeTrue()
        ->and($drop->fresh()->is_core)->toBeFalse();
});

test('reconcile does nothing when every system already has one core', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    $cleared = (new CoreModuleInvariant())->reconcileMultipleCores();

    expect($cleared)->toBe(0);
});
