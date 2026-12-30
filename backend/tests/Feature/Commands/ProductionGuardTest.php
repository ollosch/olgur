<?php

declare(strict_types=1);

use App\Data\GameImportOptions;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Services\Import\GameImporter;
use Tests\Support\GameImportFixture;
use Tests\Support\GameImportFixtures;
use Tests\Support\RecordingImportReporter;
use Tests\Support\TempDirectory;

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
    $game = GameImportFixture::create(
        'Production Guard Game',
        'production-guard-game',
        [GameImportFixtures::coreModule()],
        [
            'rules.json' => [GameImportFixtures::rule('1', ['title' => 'Rule'])],
            'idx.json' => [],
        ],
    );
    $missingDirectory = TempDirectory::create('production_guard_missing_');
    $missingDir = $missingDirectory->filePath('missing');

    withProductionEnvironment(function () use ($game, $missingDir): void {
        artisan('import:game', ['path' => $game->path()])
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
});

test('formations:compile refuses to run in production without reading the manifest or writing output', function (): void {
    $directory = TempDirectory::create('production_guard_formations_');
    $output = $directory->filePath('nested/out.json');
    $missingManifest = $directory->filePath('missing_manifest.json');
    $manifest = base_path('tests/Fixtures/formations/roster_manifest.json');

    withProductionEnvironment(function () use ($manifest, $missingManifest, $output): void {
        artisan('formations:compile', ['manifest' => $manifest, '--output' => $output])
            ->assertFailed()
            ->expectsOutputToContain('production');

        artisan('formations:compile', ['manifest' => $missingManifest, '--output' => $output])
            ->assertFailed()
            ->expectsOutputToContain('production');
    });

    expect(is_file($output))->toBeFalse();
});

test('tables:compile refuses to run in production without reading the source or writing output', function (): void {
    $directory = TempDirectory::create('production_guard_tables_');
    $output = $directory->filePath('nested/out.json');
    $missingSource = $directory->filePath('missing_source.yaml');
    $source = base_path('resources/tables/asl/ambush.yaml');

    withProductionEnvironment(function () use ($source, $missingSource, $output): void {
        artisan('tables:compile', ['source' => $source, '--output' => $output])
            ->assertFailed()
            ->expectsOutputToContain('production');

        artisan('tables:compile', ['source' => $missingSource, '--output' => $output])
            ->assertFailed()
            ->expectsOutputToContain('production');
    });

    expect(is_file($output))->toBeFalse();
});

test('GameImporter execute refuses to run in production before loading the manifest and without database writes', function (): void {
    $game = GameImportFixture::create(
        'Production Guard Callable Game',
        'production-guard-callable-game',
        [GameImportFixtures::coreModule()],
        [
            'rules.json' => [GameImportFixtures::rule('1', ['title' => 'Rule'])],
            'idx.json' => [],
        ],
    );
    $missingDirectory = TempDirectory::create('production_guard_missing_callable_');
    $missingDir = $missingDirectory->filePath('missing');

    withProductionEnvironment(function () use ($game, $missingDir): void {
        $reporter = new RecordingImportReporter();
        $success = resolve(GameImporter::class)->execute($game->path(), new GameImportOptions(), $reporter);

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
