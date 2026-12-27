<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Storage;

use function Pest\Laravel\get;

beforeEach(function (): void {
    Storage::fake('local');
});

test('serves a png image with public immutable cache headers', function (): void {
    Storage::disk('local')->put('images/asl/core/rules/C.6.5.png', 'fake-image-data');

    $response = get('/api/images/asl/core/rules/C.6.5.png')
        ->assertSuccessful()
        ->assertHeader('Content-Type', 'image/png')
        ->assertContent('fake-image-data');

    $cacheControl = (string) $response->headers->get('Cache-Control');
    expect($cacheControl)->toContain('public')
        ->toContain('max-age=31536000')
        ->toContain('immutable');
});

test('serves every media category', function (string $category): void {
    Storage::disk('local')->put(sprintf('images/asl/core/%s/battle-map.png', $category), 'fake-image-data');

    get(sprintf('/api/images/asl/core/%s/battle-map.png', $category))
        ->assertSuccessful()
        ->assertContent('fake-image-data');
})->with(['rules', 'units', 'tables']);

test('accepts mixed-case filenames with the allowed characters', function (): void {
    Storage::disk('local')->put('images/asl/core/rules/A.1.1_2-test.PNG', 'fake-image-data');

    get('/api/images/asl/core/rules/A.1.1_2-test.PNG')->assertSuccessful();
});

test('returns 404 when the file does not exist', function (): void {
    get('/api/images/asl/core/rules/C.6.5.png')->assertNotFound();
});

test('returns 404 for an invalid category', function (string $category): void {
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

test('does not require authentication', function (): void {
    Storage::disk('local')->put('images/asl/core/rules/A.1.1.png', 'fake-image-data');

    get('/api/images/asl/core/rules/A.1.1.png')->assertSuccessful();
});
