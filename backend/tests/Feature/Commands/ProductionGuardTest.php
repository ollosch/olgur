<?php

declare(strict_types=1);

use App\Data\GameImportOptions;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Services\Import\GameImporter;
use Tests\Support\GameImportTestHelpers;
use Tests\Support\RecordingImportReporter;

use function Pest\Laravel\artisan;

/**
 * Run a test callback with the application environment overridden to production.
 *
 * @param  Closure(): void  $callback
 */
function withProductionEnvironment(Closure $callback): void
{
    $originalEnvironment = (string) app()->environment();
    app()->detectEnvironment(fn (): string => 'production');

    try {
        $callback();
    } finally {
        app()->detectEnvironment(fn (): string => $originalEnvironment);
    }
}

test('import:game refuses to run in production without reading the manifest or writing to the database', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Production Guard Game',
            'slug' => 'production-guard-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => [['number' => '1', 'title' => 'Rule', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ],
    );
    $missingDir = sys_get_temp_dir().'/production_guard_missing_'.uniqid('', true);

    try {
        withProductionEnvironment(function () use ($dir, $missingDir): void {
            artisan('import:game', ['path' => $dir])
                ->assertFailed()
                ->expectsOutputToContain('production');

            artisan('import:game', ['path' => $missingDir])
                ->assertFailed()
                ->expectsOutputToContain('production');
        });

        expect(System::query()->count())->toBe(0)
            ->and(Module::query()->count())->toBe(0)
            ->and(Rule::query()->count())->toBe(0)
            ->and(IndexEntry::query()->count())->toBe(0);
    } finally {
        GameImportTestHelpers::removeGameDir($dir);
    }
});

test('formations:compile refuses to run in production without reading the manifest or writing output', function (): void {
    $output = sys_get_temp_dir().'/production_guard_formations_'.uniqid('', true).'/nested/out.json';
    $missingManifest = sys_get_temp_dir().'/production_guard_missing_manifest_'.uniqid('', true).'.json';
    $manifest = base_path('tests/Fixtures/formations/roster_manifest.json');

    try {
        withProductionEnvironment(function () use ($manifest, $missingManifest, $output): void {
            artisan('formations:compile', ['manifest' => $manifest, '--output' => $output])
                ->assertFailed()
                ->expectsOutputToContain('production');

            artisan('formations:compile', ['manifest' => $missingManifest, '--output' => $output])
                ->assertFailed()
                ->expectsOutputToContain('production');
        });

        expect(is_file($output))->toBeFalse();
    } finally {
        GameImportTestHelpers::removeGameDir(dirname($output, 2));
    }
});

test('tables:compile refuses to run in production without reading the source or writing output', function (): void {
    $output = sys_get_temp_dir().'/production_guard_tables_'.uniqid('', true).'/nested/out.json';
    $missingSource = sys_get_temp_dir().'/production_guard_missing_source_'.uniqid('', true).'.yaml';
    $source = base_path('resources/tables/asl/ambush.yaml');

    try {
        withProductionEnvironment(function () use ($source, $missingSource, $output): void {
            artisan('tables:compile', ['source' => $source, '--output' => $output])
                ->assertFailed()
                ->expectsOutputToContain('production');

            artisan('tables:compile', ['source' => $missingSource, '--output' => $output])
                ->assertFailed()
                ->expectsOutputToContain('production');
        });

        expect(is_file($output))->toBeFalse();
    } finally {
        GameImportTestHelpers::removeGameDir(dirname($output, 2));
    }
});

test('GameImporter execute refuses to run in production before loading the manifest and without database writes', function (): void {
    $dir = GameImportTestHelpers::makeGameDir(
        [
            'name' => 'Production Guard Callable Game',
            'slug' => 'production-guard-callable-game',
            'modules' => [
                ['type' => 'core', 'name' => 'Core', 'slug' => 'core', 'path' => 'rules.json', 'index' => 'idx.json'],
            ],
        ],
        [
            'rules.json' => [['number' => '1', 'title' => 'Rule', 'content' => null, 'children' => []]],
            'idx.json' => [],
        ],
    );
    $missingDir = sys_get_temp_dir().'/production_guard_missing_callable_'.uniqid('', true);

    try {
        withProductionEnvironment(function () use ($dir, $missingDir): void {
            $reporter = new RecordingImportReporter();
            $success = resolve(GameImporter::class)->execute($dir, new GameImportOptions(), $reporter);

            expect($success)->toBeFalse()
                ->and($reporter->messages)->toHaveCount(1)
                ->and($reporter->messages[0])->toContain('production');

            $missingReporter = new RecordingImportReporter();
            $missingSuccess = resolve(GameImporter::class)->execute($missingDir, new GameImportOptions(), $missingReporter);

            expect($missingSuccess)->toBeFalse()
                ->and($missingReporter->messages)->toHaveCount(1)
                ->and($missingReporter->messages[0])->toContain('production');
        });

        expect(System::query()->count())->toBe(0)
            ->and(Module::query()->count())->toBe(0)
            ->and(Rule::query()->count())->toBe(0)
            ->and(IndexEntry::query()->count())->toBe(0);
    } finally {
        GameImportTestHelpers::removeGameDir($dir);
    }
});

test('lint:broken-links remains available in production', function (): void {
    $system = System::factory()->create();
    $core = Module::factory()->for($system)->create(['slug' => 'core', 'is_core' => true]);
    Rule::factory()->for($core)->create(['number' => '1.1', 'content' => 'See {{L:1.2}}.']);
    Rule::factory()->for($core)->create(['number' => '1.2', 'content' => 'See {{L:1.1}}.', 'sort_order' => 1]);

    withProductionEnvironment(function () use ($system): void {
        artisan('lint:broken-links', ['system' => $system->slug])
            ->assertSuccessful()
            ->expectsOutputToContain('No broken links found');
    });

    expect(app()->isProduction())->toBeFalse();
});
