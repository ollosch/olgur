<?php

declare(strict_types=1);

use App\Actions\PublishModuleVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;

test('deleting an index_entry nullifies index_entry_id on its index_entry_versions', function (): void {
    $indexEntry = IndexEntry::factory()->create();
    $version = IndexEntryVersion::factory()->state(['index_entry_id' => $indexEntry->id])->create();

    $indexEntry->delete();

    expect(IndexEntryVersion::query()->find($version->id))->not->toBeNull()
        ->and(IndexEntryVersion::query()->find($version->id)->index_entry_id)->toBeNull();
});

test('deleting a module_version cascades to its index_entry_versions', function (): void {
    $moduleVersion = ModuleVersion::factory()->create();
    $version = IndexEntryVersion::factory()->state(['module_version_id' => $moduleVersion->id])->create();

    $moduleVersion->delete();

    expect(IndexEntryVersion::query()->find($version->id))->toBeNull();
});

test('publishing snapshots index entries and remaps parent ids', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $root = IndexEntry::factory()->for($module)->create(['term' => 'Alpha']);
    $child = IndexEntry::factory()->for($module)->create([
        'parent_id' => $root->id,
        'term' => 'Alpha child',
    ]);
    $grandchild = IndexEntry::factory()->for($module)->create([
        'parent_id' => $child->id,
        'term' => 'Alpha grandchild',
    ]);

    $version = resolve(PublishModuleVersion::class)->execute($module, $user, '1.0.0', '', 0, []);

    $snapshots = IndexEntryVersion::query()
        ->where('module_version_id', $version->id)
        ->get()
        ->keyBy('index_entry_id');

    expect($snapshots)->toHaveCount(3)
        ->and($snapshots[$root->id]->parent_id)->toBeNull()
        ->and($snapshots[$child->id]->parent_id)->toBe($snapshots[$root->id]->id)
        ->and($snapshots[$grandchild->id]->parent_id)->toBe($snapshots[$child->id]->id);
});
