<?php

declare(strict_types=1);

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\get;

beforeEach(function (): void {
    Storage::fake('local');
});

/**
 * @return array{System, Module}
 */
function mediaSystem(string $slug = 'asl', bool $released = true): array
{
    $system = System::factory()->create(['slug' => $slug]);
    $core = Module::factory()->for($system)->core()->create(['slug' => 'core']);
    $version = ModuleVersion::factory()->state(['module_id' => $core->id]);

    if ($released) {
        $version = $version->released();
    }

    $version->create();

    return [$system, $core];
}

test('serves a png image with public immutable cache headers and nosniff', function (): void {
    mediaSystem();
    Storage::disk('local')->put('images/asl/core/rules/C.6.5.png', 'fake-image-data');

    $response = get('/api/images/asl/core/rules/C.6.5.png')
        ->assertSuccessful()
        ->assertHeader('Content-Type', 'image/png')
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertContent('fake-image-data');

    $cacheControl = (string) $response->headers->get('Cache-Control');
    expect($cacheControl)->toContain('public')
        ->toContain('max-age=31536000')
        ->toContain('immutable');
});

test('serves every media category', function (string $category): void {
    mediaSystem();
    Storage::disk('local')->put(sprintf('images/asl/core/%s/battle-map.png', $category), 'fake-image-data');

    get(sprintf('/api/images/asl/core/%s/battle-map.png', $category))
        ->assertSuccessful()
        ->assertContent('fake-image-data');
})->with(['rules', 'units', 'tables']);

test('accepts mixed-case filenames with the allowed characters', function (): void {
    mediaSystem();
    Storage::disk('local')->put('images/asl/core/rules/A.1.1_2-test.PNG', 'fake-image-data');

    get('/api/images/asl/core/rules/A.1.1_2-test.PNG')->assertSuccessful();
});

test('returns 404 when the file does not exist', function (): void {
    mediaSystem();

    get('/api/images/asl/core/rules/C.6.5.png')->assertNotFound();
});

test('returns 404 for an invalid category', function (string $category): void {
    mediaSystem();
    Storage::disk('local')->put(sprintf('images/asl/core/%s/A.1.1.png', $category), 'fake-image-data');

    get(sprintf('/api/images/asl/core/%s/A.1.1.png', $category))->assertNotFound();
})->with(['images', 'foo', 'RULES', '']);

test('returns 404 for an invalid filename', function (string $filename): void {
    get('/api/images/asl/core/rules/'.$filename)->assertNotFound();
})->with([
    'C.6.5',
    'C.6.5.jpg',
    'bad name.png',
    'bad%20name.png',
    'bad$name.png',
]);

test('returns 404 for path traversal or invalid path segments', function (string $path): void {
    get($path)->assertNotFound();
})->with([
    '/api/images/../core/rules/A.1.1.png',
    '/api/images/asl/../rules/A.1.1.png',
    '/api/images/asl/core/rules/../secret.png',
    '/api/images/asl/core/rules/foo/bar.png',
    '/api/images/asl/core/rules/foo%2Fbar.png',
    '/api/images/asl!/core/rules/A.1.1.png',
    '/api/images/asl/core!/rules/A.1.1.png',
    '/api/images/asl%20x/core/rules/A.1.1.png',
    '/api/images/asl/core%20y/rules/A.1.1.png',
]);

test('returns 404 when the system or module does not exist', function (): void {
    mediaSystem();
    Storage::disk('local')->put('images/other/core/rules/A.1.1.png', 'fake-image-data');

    get('/api/images/other/core/rules/A.1.1.png')->assertNotFound();
    get('/api/images/asl/missing/rules/A.1.1.png')->assertNotFound();
});

test('unauthenticated callers receive not found for an unreleased module', function (): void {
    [$system] = mediaSystem();
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->create(['released_at' => null]);
    Storage::disk('local')->put('images/asl/expansion/rules/A.1.1.png', 'fake-image-data');

    get('/api/images/asl/expansion/rules/A.1.1.png')->assertNotFound();
});

test('unauthenticated callers receive not found for a system without a released core', function (): void {
    mediaSystem('asl', released: false);
    Storage::disk('local')->put('images/asl/core/rules/A.1.1.png', 'fake-image-data');

    get('/api/images/asl/core/rules/A.1.1.png')->assertNotFound();
});

test('authenticated callers may access media from an unreleased module', function (): void {
    [$system] = mediaSystem();
    $expansion = Module::factory()->for($system)->create(['slug' => 'expansion']);
    ModuleVersion::factory()->state(['module_id' => $expansion->id])->create(['released_at' => null]);
    Storage::disk('local')->put('images/asl/expansion/rules/A.1.1.png', 'fake-image-data');

    actingAs(User::factory()->create());

    $response = get('/api/images/asl/expansion/rules/A.1.1.png')
        ->assertSuccessful()
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertContent('fake-image-data');

    $cacheControl = (string) $response->headers->get('Cache-Control');
    expect($cacheControl)->not->toContain('public');
});

test('authenticated callers may access media from an unavailable system', function (): void {
    mediaSystem('asl', released: false);
    Storage::disk('local')->put('images/asl/core/rules/A.1.1.png', 'fake-image-data');

    actingAs(User::factory()->create());

    get('/api/images/asl/core/rules/A.1.1.png')
        ->assertSuccessful()
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertContent('fake-image-data');
});

test('does not require authentication', function (): void {
    mediaSystem();
    Storage::disk('local')->put('images/asl/core/rules/A.1.1.png', 'fake-image-data');

    get('/api/images/asl/core/rules/A.1.1.png')->assertSuccessful();
});

test('media resolution does not repeat the module lookup query', function (): void {
    mediaSystem();
    Storage::disk('local')->put('images/asl/core/rules/A.1.1.png', 'fake-image-data');

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        $queries[] = $query->sql;
    });

    get('/api/images/asl/core/rules/A.1.1.png')->assertSuccessful();

    $moduleLookups = collect($queries)->filter(
        fn (string $sql): bool => str_contains($sql, 'modules') && str_contains($sql, 'slug'),
    );

    expect($moduleLookups)->toHaveCount(1);
});
