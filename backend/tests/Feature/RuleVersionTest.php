<?php

declare(strict_types=1);

use App\Actions\PublishModuleVersion;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\RuleVersion;
use App\Models\System;
use App\Models\User;

test('a rule_version can be created with factory defaults', function (): void {
    $ruleVersion = RuleVersion::factory()->create();

    expect($ruleVersion->id)->toBeString()
        ->and($ruleVersion->rule_id)->toBeString()
        ->and($ruleVersion->module_version_id)->toBeString()
        ->and($ruleVersion->parent_id)->toBeNull()
        ->and($ruleVersion->number)->toBeString()
        ->and($ruleVersion->title)->toBeString();
});

test('rule_version uses ulid primary key', function (): void {
    $ruleVersion = RuleVersion::factory()->create();

    expect($ruleVersion->id)->toBeString()->toHaveLength(26);
});

test('deleting a rule nullifies rule_id on its rule_versions', function (): void {
    $rule = Rule::factory()->create();
    $ruleVersion = RuleVersion::factory()->state(['rule_id' => $rule->id])->create();

    $rule->delete();

    expect(RuleVersion::query()->find($ruleVersion->id))->not->toBeNull()
        ->and(RuleVersion::query()->find($ruleVersion->id)->rule_id)->toBeNull();
});

test('deleting a module_version cascades to its rule_versions', function (): void {
    $moduleVersion = ModuleVersion::factory()->create();
    $ruleVersion = RuleVersion::factory()->state(['module_version_id' => $moduleVersion->id])->create();

    $moduleVersion->delete();

    expect(RuleVersion::query()->find($ruleVersion->id))->toBeNull();
});

test('rule_version sort_order is cast to integer', function (): void {
    $ruleVersion = RuleVersion::factory()->create(['sort_order' => 5]);

    expect($ruleVersion->sort_order)->toBeInt()->toBe(5);
});

test('publishing snapshots rules and remaps parent ids', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $root = Rule::factory()->for($module)->create(['number' => '1', 'sort_order' => 1]);
    $child = Rule::factory()->for($module)->create([
        'parent_id' => $root->id,
        'number' => '1.1',
        'sort_order' => 2,
    ]);
    $grandchild = Rule::factory()->for($module)->create([
        'parent_id' => $child->id,
        'number' => '1.1.1',
        'sort_order' => 3,
    ]);

    $version = resolve(PublishModuleVersion::class)->execute($module, $user, '1.0.0', '', 0, []);

    $snapshots = RuleVersion::query()
        ->where('module_version_id', $version->id)
        ->get()
        ->keyBy('rule_id');

    expect($snapshots)->toHaveCount(3)
        ->and($snapshots[$root->id]->parent_id)->toBeNull()
        ->and($snapshots[$child->id]->parent_id)->toBe($snapshots[$root->id]->id)
        ->and($snapshots[$grandchild->id]->parent_id)->toBe($snapshots[$child->id]->id);
});
