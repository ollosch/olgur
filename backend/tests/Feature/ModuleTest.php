<?php

declare(strict_types=1);

use App\Data\ModuleConfig;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

test('a module can be created with factory defaults', function (): void {
    $module = Module::factory()->create();

    expect($module->id)->toBeString()
        ->and($module->slug)->toBeString()
        ->and($module->name)->toBeString()
        ->and($module->is_core)->toBeFalse()
        ->and($module->config)->toBeInstanceOf(ModuleConfig::class)
        ->and($module->config->toArray())->toBe([]);
});

test('module uses ulid primary key', function (): void {
    $module = Module::factory()->create();

    expect($module->id)->toBeString()->toHaveLength(26);
});

test('module slug is unique per system', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['slug' => 'core']);

    expect(fn () => Module::factory()->for($system)->create(['slug' => 'core']))
        ->toThrow(QueryException::class);
});

test('same slug is allowed across different systems', function (): void {
    Module::factory()->create(['slug' => 'core']);
    $other = Module::factory()->create(['slug' => 'core']);

    expect($other->exists)->toBeTrue();
});

test('a system cannot hold two core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->core()->create();

    expect(fn () => Module::factory()->for($system)->create([
        'slug' => 'second-core',
        'is_core' => true,
    ]))->toThrow(QueryException::class);
});

test('a system can hold many non-core modules', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create();
    Module::factory()->for($system)->create();

    expect($system->modules()->count())->toBe(2);
});

test('different systems may each have one core module', function (): void {
    $first = System::factory()->create();
    $second = System::factory()->create();
    $firstCore = Module::factory()->for($first)->core()->create();
    $secondCore = Module::factory()->for($second)->core()->create();

    expect($first->coreModule()?->id)->toBe($firstCore->id)
        ->and($second->coreModule()?->id)->toBe($secondCore->id);
});

test('module config retains arbitrary values', function (): void {
    $module = Module::factory()->create([
        'config' => [
            'display' => ['theme' => 'dark'],
        ],
    ]);
    $module->refresh();

    expect($module->config->toArray())->toBe([
        'display' => ['theme' => 'dark'],
    ]);
});

test('module is_core is cast to boolean', function (): void {
    $module = Module::factory()->core()->create();

    expect($module->is_core)->toBeBool()->toBeTrue();
});

test('module belongs to a system', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->system->id)->toBe($system->id);
});

test('system has many modules ordered by sort_order', function (): void {
    $system = System::factory()->create();
    Module::factory()->for($system)->create(['sort_order' => 10, 'slug' => 'expansion']);
    Module::factory()->for($system)->create(['sort_order' => 0, 'slug' => 'core']);

    $slugs = $system->modules->pluck('slug')->all();

    expect($slugs)->toBe(['core', 'expansion']);
});

test('deleting a system cascades to its modules', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    $system->delete();

    expect(Module::query()->find($module->id))->toBeNull();
});

// ── Module::sop ──────────────────────────────────────────────────────────────

test('sop returns the module sop row', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    $sop = GameDatum::factory()->for($module)->create(['type' => GameDataType::Sop, 'slug' => 'asop']);

    expect($module->sop()?->id)->toBe($sop->id);
});

test('sop returns null when the module has no sop', function (): void {
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    GameDatum::factory()->for($module)->create(['type' => GameDataType::Table, 'slug' => 'ift']);

    expect($module->sop())->toBeNull();
});

// ── Module::isSubscriber ──────────────────────────────────────────────────────

test('isSubscriber returns true when user has a subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->create();

    expect($module->isSubscriber($user))->toBeTrue();
});

test('isSubscriber returns false when user has no subscription', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->isSubscriber($user))->toBeFalse();
});

// ── Module::isEditor ──────────────────────────────────────────────────────

test('isEditor returns true when user is an editor', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Subscription::factory()->for($user)->for($module)->editor()->create();

    expect($module->isEditor($user))->toBeTrue();
});

test('isEditor returns false when user is not an editor', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();

    expect($module->isEditor($user))->toBeFalse();
});

// ── Module::latestReleasedVersion ────────────────────────────────────────────

test('latestReleasedVersion returns the most recently released version', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '0.9.0',
        'released_at' => now()->subDay(),
    ]);
    $latest = ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '1.1.0',
        'released_at' => now(),
    ]);
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
        'version_string' => '2.0.0',
        'released_at' => null,
    ]);

    expect($module->latestReleasedVersion()?->id)->toBe($latest->id)
        ->and($module->relationLoaded('versions'))->toBeFalse()
        ->and($module->relationLoaded('releasedVersions'))->toBeFalse();
});

test('latestReleasedVersion breaks equal released_at ties by created_at then id', function (): void {
    $module = Module::factory()->create();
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

    expect($module->latestReleasedVersion()?->id)->toBe($createdLater->id);

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($createdLater->id)
        ->and($createdEarlier->id)->not->toBe($createdLater->id);
});

test('latestReleasedVersion breaks equal released_at and created_at ties by id', function (): void {
    $module = Module::factory()->create();
    $releasedAt = '2026-01-01 12:00:00';
    ModuleVersion::factory()->state(['module_id' => $module->id])->create([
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

    expect($module->latestReleasedVersion()?->id)->toBe($higherId->id);

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($higherId->id);
});

test('latestReleasedVersion reads the eager-loaded relation when present', function (): void {
    $module = Module::factory()->create();
    $released = ModuleVersion::factory()->state(['module_id' => $module->id])->released()->create();

    $module->load('versions');

    expect($module->latestReleasedVersion()?->id)->toBe($released->id);
});

test('latestReleasedVersionRecord eager loads only the latest released version per module', function (): void {
    $first = Module::factory()->create();
    $second = Module::factory()->create();
    ModuleVersion::factory()->state(['module_id' => $first->id])->create(['released_at' => now()->subDays(2)]);
    $latest = ModuleVersion::factory()->state(['module_id' => $first->id])->released()->create(['released_at' => now()]);
    ModuleVersion::factory()->state(['module_id' => $first->id])->create(['released_at' => null]);
    ModuleVersion::factory()->state(['module_id' => $second->id])->create(['released_at' => null]);

    $versionQueries = [];
    DB::listen(function (QueryExecuted $query) use (&$versionQueries): void {
        if (str_contains($query->sql, 'module_versions')) {
            $versionQueries[] = $query->sql;
        }
    });

    $modules = Module::query()->with('latestReleasedVersionRecord')->get()->keyBy('id');

    expect($versionQueries)->toHaveCount(1)
        ->and($modules[$first->id]->latestReleasedVersionRecord?->id)->toBe($latest->id)
        ->and($modules[$first->id]->latestReleasedVersion()?->id)->toBe($latest->id)
        ->and($modules[$second->id]->latestReleasedVersionRecord)->toBeNull()
        ->and($modules[$second->id]->latestReleasedVersion())->toBeNull();

    expect(mb_strtolower($versionQueries[0]))
        ->toContain('released_at')
        ->toContain('is not null')
        ->toContain('max(');

    foreach (range(1, 3) as $index) {
        $extra = Module::factory()->create();
        ModuleVersion::factory()->state(['module_id' => $extra->id])->released()->create(['released_at' => now()->subDay()]);
        ModuleVersion::factory()->state(['module_id' => $extra->id])->released()->create(['released_at' => now()]);
    }

    $versionQueries = [];
    $modules = Module::query()->with('latestReleasedVersionRecord')->get();

    expect($versionQueries)->toHaveCount(1)
        ->and($modules)->toHaveCount(5);
});

test('latestReleasedVersion returns null when nothing is released', function (): void {
    $module = Module::factory()->create();
    ModuleVersion::factory()->state(['module_id' => $module->id])->create(['released_at' => null]);

    expect($module->latestReleasedVersion())->toBeNull();
});

test('latestReleasedVersion comparator matches the shared ordering columns for identical versions', function (): void {
    $version = ModuleVersion::factory()->state(['module_id' => Module::factory()])->released()->create();

    expect(ModuleVersion::latestReleaseOrderColumns())->toBe(['released_at', 'created_at', 'id'])
        ->and(ModuleVersion::compareLatestRelease($version, $version))->toBe(0);
});

// ── ModuleConfig::coverImage ─────────────────────────────────────────────────

test('coverImage returns the configured url', function (): void {
    $module = Module::factory()->create([
        'config' => ['cover_image' => 'https://example.com/cover.png'],
    ]);

    expect($module->config->coverImage())->toBe('https://example.com/cover.png');
});

test('coverImage ignores non-string values', function (): void {
    $module = Module::factory()->create([
        'config' => ['cover_image' => ['not-a-url']],
    ]);

    expect($module->config->coverImage())->toBeNull();
});
