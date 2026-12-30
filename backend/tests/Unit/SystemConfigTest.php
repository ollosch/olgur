<?php

declare(strict_types=1);

use App\Data\SystemConfig;
use App\Http\Requests\Concerns\ValidatesSystemConfig;
use Illuminate\Support\Facades\Validator;

test('SystemConfig::fromArray defaults proofread_threshold to 3', function (): void {
    $config = SystemConfig::fromArray([]);

    expect($config->proofreadThreshold)->toBe(3)
        ->and($config->proofreadThreshold())->toBe(3);
});

test('SystemConfig::fromArray uses a provided proofread_threshold', function (): void {
    $config = SystemConfig::fromArray(['proofread_threshold' => 5]);

    expect($config->proofreadThreshold)->toBe(5)
        ->and($config->proofreadThreshold())->toBe(5);
});

test('SystemConfig::withTocDepth replaces toc_depth and preserves other fields', function (): void {
    $config = SystemConfig::fromArray([
        'global_rule_numbers' => true,
        'toc_depth' => 3,
        'cover_image' => 'https://example.com/cover.png',
        'proofread_threshold' => 5,
        'collapse_examples' => true,
        'show_images' => false,
    ]);

    $updated = $config->withTocDepth(1);

    expect($updated->toArray())->toBe([
        'global_rule_numbers' => true,
        'toc_depth' => 1,
        'cover_image' => 'https://example.com/cover.png',
        'proofread_threshold' => 5,
        'collapse_examples' => true,
        'show_images' => false,
    ])
        ->and($config->tocDepth)->toBe(3);
});

test('system config cover_image rule accepts only http and https urls', function (): void {
    $request = new class
    {
        use ValidatesSystemConfig;

        /**
         * @return array<string, mixed>
         */
        public function rules(): array
        {
            return $this->systemConfigRules();
        }

        /**
         * @return array<string, mixed>
         */
        public function validated(): array
        {
            return [];
        }
    };

    foreach (['http://example.com/cover.png', 'https://example.com/cover.png'] as $url) {
        expect(Validator::make(['config' => ['cover_image' => $url]], $request->rules())->passes())->toBeTrue();
    }

    foreach ([
        'data://example.com/cover.png',
        'file://example.com/cover.png',
        'view-source://example.com/cover.png',
        'javascript:alert(1)',
        'ftp://example.com/cover.png',
        'not-a-url',
    ] as $url) {
        expect(Validator::make(['config' => ['cover_image' => $url]], $request->rules())->fails())->toBeTrue();
    }
});
