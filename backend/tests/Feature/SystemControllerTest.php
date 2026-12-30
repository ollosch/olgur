<?php

declare(strict_types=1);

use App\Models\Membership;
use App\Models\Module;
use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

// ── Unauthenticated ──────────────────────────────────────────────────────────

test('unauthenticated requests are rejected', function (string $method, string $path): void {
    $this->$method($path)->assertUnauthorized();
})->with([
    'index' => ['getJson',    '/api/systems'],
    'store' => ['postJson',   '/api/systems'],
    'show' => ['getJson',    '/api/systems/fake-id'],
    'update' => ['patchJson',  '/api/systems/fake-id'],
    'destroy' => ['deleteJson', '/api/systems/fake-id'],
]);

// ── index ────────────────────────────────────────────────────────────────────

test('index returns member systems ordered by name', function (): void {
    $user = User::factory()->create();
    $zebra = System::factory()->create(['name' => 'Zebra Game', 'slug' => 'zebra-game']);
    $alpha = System::factory()->create(['name' => 'Alpha Game', 'slug' => 'alpha-game']);
    System::factory()->create(['name' => 'Hidden Game', 'slug' => 'hidden-game']);
    Membership::factory()->for($user)->for($zebra)->create();
    Membership::factory()->for($user)->for($alpha)->create();

    actingAs($user);

    $response = getJson('/api/systems')
        ->assertSuccessful();

    $names = collect($response->json('data'))->pluck('name')->all();
    expect($names)->toBe(['Alpha Game', 'Zebra Game']);
});

test('index returns systems as resource collection', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();

    actingAs($user);

    $response = getJson('/api/systems')
        ->assertSuccessful();

    $response->assertJsonStructure([
        'data' => [['id', 'slug', 'name', 'description', 'config', 'created_at', 'updated_at']],
    ]);

    expect($response->json('data.0.id'))->toBe($system->id);
});

test('index query count stays flat as system rows grow', function (): void {
    $user = User::factory()->create();
    $first = System::factory()->create();
    Membership::factory()->for($user)->for($first)->create();
    actingAs($user);

    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries): void {
        if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
            $queries[] = $query->sql;
        }
    });

    getJson('/api/systems')->assertSuccessful();
    $smallCount = count($queries);

    foreach (range(1, 4) as $index) {
        $system = System::factory()->create(['slug' => 'extra-system-'.$index]);
        Membership::factory()->for($user)->for($system)->create();
    }

    $queries = [];
    $response = getJson('/api/systems')->assertSuccessful();
    $largeCount = count($queries);

    expect($response->json('data'))->toHaveCount(5)
        ->and($largeCount)->toBe($smallCount);
});

// ── store ────────────────────────────────────────────────────────────────────

test('store creates a system', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    $payload = [
        'slug' => 'asl',
        'name' => 'Advanced Squad Leader',
        'description' => 'A tactical wargame.',
        'config' => [
            'toc_depth' => 3,
            'global_rule_numbers' => false,
        ],
    ];

    $response = postJson('/api/systems', $payload)
        ->assertCreated();

    $response->assertJsonPath('data.slug', 'asl');
    $response->assertJsonPath('data.name', 'Advanced Squad Leader');
    $response->assertJsonPath('data.config.toc_depth', 3);

    assertDatabaseHas('systems', ['slug' => 'asl']);
});

test('store requires slug and name', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['slug', 'name']);
});

test('store rejects duplicate slug', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);
    System::factory()->create(['slug' => 'taken']);

    postJson('/api/systems', ['slug' => 'taken', 'name' => 'Other'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['slug']);
});

test('store rejects invalid slug', function (string $slug): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', ['slug' => $slug, 'name' => 'Other'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['slug']);
})->with([
    'space' => 'not a slug',
    'slash' => 'not/a-slug',
    'empty' => '',
    'too long' => str_repeat('a', 256),
]);

test('store allows any authenticated user to create a system', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'asl',
        'name' => 'ASL',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
            'global_rule_numbers' => false,
        ],
    ])->assertCreated();
});

// ── show ─────────────────────────────────────────────────────────────────────

test('show returns a single system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    Membership::factory()->for($user)->for($system)->create();
    actingAs($user);

    $response = getJson('/api/systems/'.$system->id)
        ->assertSuccessful()
        ->assertJsonPath('data.id', $system->id)
        ->assertJsonPath('data.slug', $system->slug);
});

test('show is forbidden for non-members', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    getJson('/api/systems/'.$system->id)->assertForbidden();
});

test('show returns 404 for unknown system', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    getJson('/api/systems/nonexistent-id')
        ->assertNotFound();
});

// ── update ───────────────────────────────────────────────────────────────────

test('update modifies a system', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'name' => 'Updated Name',
        'description' => $system->description,
        'config' => $system->config ?? [],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.name', 'Updated Name')
        ->assertJsonPath('data.slug', $system->slug);

    assertDatabaseHas('systems', ['id' => $system->id, 'name' => 'Updated Name']);
});

test('update ignores a submitted slug and keeps the stored slug unchanged', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['slug' => 'mine']);
    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'slug' => 'renamed',
        'name' => 'Updated Name',
        'description' => $system->description,
        'config' => $system->config ?? [],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.slug', 'mine');

    expect($system->fresh()->slug)->toBe('mine');
});

test('update ignores a submitted slug that matches another system', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);
    System::factory()->create(['slug' => 'taken']);
    $other = System::factory()->create(['slug' => 'mine']);

    patchJson('/api/systems/'.$other->id, [
        'slug' => 'taken',
        'name' => $other->name,
        'description' => $other->description,
        'config' => $other->config ?? [],
    ])
        ->assertSuccessful()
        ->assertJsonPath('data.slug', 'mine');

    expect($other->fresh()->slug)->toBe('mine');
});

test('update is forbidden for non-super-admin', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => 'Hacked',
        'description' => $system->description,
        'config' => $system->config ?? [],
    ])
        ->assertForbidden();
});

test('system admin can update their system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => 'Admin Updated',
        'description' => $system->description,
        'config' => $system->config ?? [],
    ])
        ->assertOk()
        ->assertJsonPath('data.name', 'Admin Updated');
});

test('module editor cannot update the system', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    $module = Module::factory()->for($system)->create();
    Membership::factory()->for($user)->for($system)->create(['admin' => false]);
    Subscription::factory()->for($user)->for($module)->editor()->create();
    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => 'Hijacked',
        'description' => $system->description,
        'config' => $system->config?->toArray() ?? [],
    ])->assertForbidden();
});

test('update preserves unrelated config keys', function (): void {
    $system = System::factory()->create([
        'config' => [
            'global_rule_numbers' => true,
            'toc_depth' => 4,
            'proofread_threshold' => 5,
            'cover_image' => 'https://example.com/old.png',
        ],
    ]);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => 'Renamed',
        'description' => 'New description',
        'config' => [
            'global_rule_numbers' => true,
            'toc_depth' => 4,
            'proofread_threshold' => 5,
            'cover_image' => 'https://example.com/new.png',
        ],
    ])->assertSuccessful()
        ->assertJsonPath('data.name', 'Renamed')
        ->assertJsonPath('data.description', 'New description')
        ->assertJsonPath('data.config.cover_image', 'https://example.com/new.png')
        ->assertJsonPath('data.config.global_rule_numbers', true)
        ->assertJsonPath('data.config.toc_depth', 4)
        ->assertJsonPath('data.config.proofread_threshold', 5);
});

test('store accepts http and https config.cover_image urls', function (string $url): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'cover-image',
        'name' => 'Cover Image',
        'description' => '',
        'config' => ['cover_image' => $url],
    ])->assertCreated()
        ->assertJsonPath('data.config.cover_image', $url);
})->with([
    'http' => 'http://example.com/cover.png',
    'https' => 'https://example.com/cover.png',
]);

test('update accepts http and https config.cover_image urls', function (string $url): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['cover_image' => $url],
    ])->assertSuccessful()
        ->assertJsonPath('data.config.cover_image', $url);
})->with([
    'http' => 'http://example.com/cover.png',
    'https' => 'https://example.com/cover.png',
]);

test('update rejects an invalid config.cover_image url', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['cover_image' => 'not-a-url'],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config.cover_image']);
});

// ── destroy ───────────────────────────────────────────────────────────────────

test('destroy deletes a system', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create();
    actingAs($user);

    deleteJson('/api/systems/'.$system->id)
        ->assertNoContent();

    assertDatabaseMissing('systems', ['id' => $system->id]);
});

test('destroy returns 404 for unknown system', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    deleteJson('/api/systems/nonexistent-id')
        ->assertNotFound();
});

test('destroy is forbidden for non-super-admin', function (): void {
    $user = User::factory()->create();
    $system = System::factory()->create();
    actingAs($user);

    deleteJson('/api/systems/'.$system->id)
        ->assertForbidden();
});

test('system admin can delete their system', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    deleteJson('/api/systems/'.$system->id)
        ->assertNoContent();

    assertDatabaseMissing('systems', ['id' => $system->id]);
});

// ── config fields ─────────────────────────────────────────────────────────────

test('store accepts global_rule_numbers in config', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'rcs',
        'name' => 'RCS',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
            'global_rule_numbers' => true,
        ],
    ])->assertCreated();

    expect($response->json('data.config.global_rule_numbers'))->toBeTrue();
});

test('store accepts global_rule_numbers when false', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'ace',
        'name' => 'ACE',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
            'global_rule_numbers' => false,
        ],
    ])->assertCreated();

    expect($response->json('data.config.global_rule_numbers'))->toBeFalse();
});

test('store rejects invalid global_rule_numbers', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'bad',
        'name' => 'Bad',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
            'global_rule_numbers' => 'invalid',
        ],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config.global_rule_numbers']);
});

test('update ignores global_rule_numbers — it is immutable', function (): void {
    $user = User::factory()->superAdmin()->create();
    $system = System::factory()->create(['config' => ['global_rule_numbers' => false]]);
    actingAs($user);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['global_rule_numbers' => true],
    ])->assertSuccessful()
        ->assertJsonPath('data.config.global_rule_numbers', false);
});

test('store normalises a partial system config with typed defaults', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'defaults',
        'name' => 'Defaults',
        'description' => '',
        'config' => ['toc_depth' => 2],
    ])->assertCreated();

    expect($response->json('data.config'))->toBe([
        'global_rule_numbers' => false,
        'toc_depth' => 2,
        'cover_image' => null,
        'proofread_threshold' => 3,
        'collapse_examples' => false,
        'show_images' => true,
    ]);
});

test('store accepts collapse_examples and show_images in config', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'display-config',
        'name' => 'Display Config',
        'description' => '',
        'config' => [
            'collapse_examples' => true,
            'show_images' => false,
        ],
    ])->assertCreated()
        ->assertJsonPath('data.config.collapse_examples', true)
        ->assertJsonPath('data.config.show_images', false);
});

test('store accepts a valid proofread_threshold in config', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'proofreads',
        'name' => 'Proofreads',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
            'proofread_threshold' => 5,
        ],
    ])->assertCreated()
        ->assertJsonPath('data.config.proofread_threshold', 5);
});

test('store rejects invalid system config values', function (string $key, mixed $value): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'invalid-config',
        'name' => 'Invalid Config',
        'description' => '',
        'config' => [$key => $value],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config.'.$key]);
})->with([
    'toc_depth is not an integer' => ['toc_depth', 'deep'],
    'toc_depth is below minimum' => ['toc_depth', -1],
    'proofread_threshold is not an integer' => ['proofread_threshold', 'many'],
    'proofread_threshold is below minimum' => ['proofread_threshold', 0],
    'global_rule_numbers is not a boolean' => ['global_rule_numbers', 'yes'],
    'cover_image is not a url' => ['cover_image', 'not-a-url'],
    'cover_image uses data scheme' => ['cover_image', 'data://example.com/cover.png'],
    'cover_image uses file scheme' => ['cover_image', 'file://example.com/cover.png'],
    'cover_image uses view-source scheme' => ['cover_image', 'view-source://example.com/cover.png'],
    'cover_image uses javascript scheme' => ['cover_image', 'javascript:alert(1)'],
    'cover_image uses ftp scheme' => ['cover_image', 'ftp://example.com/cover.png'],
    'collapse_examples is not a boolean' => ['collapse_examples', 'yes'],
    'show_images is not a boolean' => ['show_images', 'no'],
]);

test('store accepts toc_depth 0 and defaults omitted toc_depth to 0', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'zero-toc',
        'name' => 'Zero Toc',
        'description' => '',
        'config' => ['toc_depth' => 0],
    ])->assertCreated()
        ->assertJsonPath('data.config.toc_depth', 0);

    postJson('/api/systems', [
        'slug' => 'omitted-toc',
        'name' => 'Omitted Toc',
        'description' => '',
        'config' => [],
    ])->assertCreated()
        ->assertJsonPath('data.config.toc_depth', 0);
});

test('store rejects unknown system config keys', function (): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'unknown-key',
        'name' => 'Unknown Key',
        'description' => '',
        'config' => ['toc_depth' => 1, 'unexpected' => true],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);
});

test('store rejects malformed system config payloads', function (mixed $config): void {
    $user = User::factory()->superAdmin()->create();
    actingAs($user);

    postJson('/api/systems', [
        'slug' => 'malformed-config',
        'name' => 'Malformed Config',
        'description' => '',
        'config' => $config,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);
})->with([
    'string' => 'not-an-object',
    'list' => [['unexpected']],
    'missing' => null,
]);

test('update validates every typed system config key', function (string $key, mixed $value): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => [$key => $value],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config.'.$key]);
})->with([
    'toc_depth is not an integer' => ['toc_depth', 'deep'],
    'toc_depth is below minimum' => ['toc_depth', -1],
    'proofread_threshold is not an integer' => ['proofread_threshold', 'many'],
    'proofread_threshold is below minimum' => ['proofread_threshold', 0],
    'global_rule_numbers is not a boolean' => ['global_rule_numbers', 'yes'],
    'cover_image is not a url' => ['cover_image', 'not-a-url'],
    'cover_image uses data scheme' => ['cover_image', 'data://example.com/cover.png'],
    'cover_image uses file scheme' => ['cover_image', 'file://example.com/cover.png'],
    'cover_image uses view-source scheme' => ['cover_image', 'view-source://example.com/cover.png'],
    'cover_image uses javascript scheme' => ['cover_image', 'javascript:alert(1)'],
    'cover_image uses ftp scheme' => ['cover_image', 'ftp://example.com/cover.png'],
    'collapse_examples is not a boolean' => ['collapse_examples', 'yes'],
    'show_images is not a boolean' => ['show_images', 'no'],
]);

test('update accepts toc_depth 0', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['toc_depth' => 0],
    ])->assertSuccessful()
        ->assertJsonPath('data.config.toc_depth', 0);
});

test('update rejects unknown system config keys', function (): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['toc_depth' => 1, 'unexpected' => true],
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);
});

test('update rejects malformed system config payloads', function (mixed $config): void {
    $system = System::factory()->create();
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => $config,
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['config']);
})->with([
    'string' => 'not-an-object',
    'list' => [['unexpected']],
    'missing' => null,
]);

test('update persists the validated mutable system config while preserving immutable global_rule_numbers', function (): void {
    $system = System::factory()->create([
        'config' => [
            'global_rule_numbers' => true,
            'toc_depth' => 4,
            'proofread_threshold' => 5,
            'cover_image' => 'https://example.com/old.png',
        ],
    ]);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => [
            'global_rule_numbers' => false,
            'toc_depth' => 2,
            'proofread_threshold' => 7,
            'cover_image' => 'https://example.com/new.png',
            'collapse_examples' => true,
            'show_images' => false,
        ],
    ])->assertSuccessful()
        ->assertJsonPath('data.config.global_rule_numbers', true)
        ->assertJsonPath('data.config.toc_depth', 2)
        ->assertJsonPath('data.config.proofread_threshold', 7)
        ->assertJsonPath('data.config.cover_image', 'https://example.com/new.png')
        ->assertJsonPath('data.config.collapse_examples', true)
        ->assertJsonPath('data.config.show_images', false);

    expect($system->fresh()->config?->toArray())->toBe([
        'global_rule_numbers' => true,
        'toc_depth' => 2,
        'cover_image' => 'https://example.com/new.png',
        'proofread_threshold' => 7,
        'collapse_examples' => true,
        'show_images' => false,
    ]);
});

test('update preserves stored global_rule_numbers and fills typed defaults for omitted config keys', function (): void {
    $system = System::factory()->create([
        'config' => [
            'global_rule_numbers' => true,
            'toc_depth' => 4,
            'proofread_threshold' => 5,
        ],
    ]);
    $admin = User::factory()->create();
    Membership::factory()->for($admin)->for($system)->admin()->create();
    actingAs($admin);

    patchJson('/api/systems/'.$system->id, [
        'slug' => $system->slug,
        'name' => $system->name,
        'description' => $system->description,
        'config' => ['cover_image' => null],
    ])->assertSuccessful()
        ->assertJsonPath('data.config.global_rule_numbers', true)
        ->assertJsonPath('data.config.toc_depth', 0)
        ->assertJsonPath('data.config.proofread_threshold', 3)
        ->assertJsonPath('data.config.cover_image', null)
        ->assertJsonPath('data.config.collapse_examples', false)
        ->assertJsonPath('data.config.show_images', true);
});

// ── creator auto-membership ───────────────────────────────────────────────────

test('store creates an admin membership for the creator', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'my-system',
        'name' => 'My System',
        'description' => '',
        'config' => [
            'global_rule_numbers' => false,
            'toc_depth' => 1,
        ],
    ])->assertCreated();

    $systemId = $response->json('data.id');

    assertDatabaseHas('memberships', [
        'user_id' => $user->id,
        'system_id' => $systemId,
        'admin' => true,
    ]);
});

// ── auto core module ──────────────────────────────────────────────────────────

test('store auto-creates a core module when global_rule_numbers is false', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'my-system',
        'name' => 'My System',
        'description' => '',
        'config' => [
            'global_rule_numbers' => false,
            'toc_depth' => 1,
        ],
    ])->assertCreated();

    $systemId = $response->json('data.id');
    $system = System::query()->find($systemId);

    expect($system)->not->toBeNull();

    /** @var System $system */
    $coreModule = $system->modules()->where('is_core', true)->first();

    expect($coreModule)->not->toBeNull()
        ->and($coreModule->name)->toBe('Core')
        ->and($coreModule->slug)->toBe('core');

    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $coreModule->id,
        'editor' => true,
    ]);
});

test('store auto-creates a core module when global_rule_numbers is true', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'my-system',
        'name' => 'My System',
        'description' => '',
        'config' => [
            'global_rule_numbers' => true,
            'toc_depth' => 1,
        ],
    ])->assertCreated();

    $systemId = $response->json('data.id');
    $system = System::query()->find($systemId);

    expect($system)->not->toBeNull();

    /** @var System $system */
    $coreModule = $system->modules()->where('is_core', true)->first();

    expect($coreModule)->not->toBeNull();

    assertDatabaseHas('subscriptions', [
        'user_id' => $user->id,
        'module_id' => $coreModule->id,
        'editor' => true,
    ]);
});

test('store auto-creates a core module when config is omitted', function (): void {
    $user = User::factory()->create();
    actingAs($user);

    $response = postJson('/api/systems', [
        'slug' => 'my-system',
        'name' => 'My System',
        'description' => '',
        'config' => [
            'toc_depth' => 1,
        ],
    ])->assertCreated();

    $systemId = $response->json('data.id');
    $system = System::query()->find($systemId);

    expect($system)->not->toBeNull();

    /** @var System $system */
    expect($system->modules()->where('is_core', true)->exists())->toBeTrue();
});
