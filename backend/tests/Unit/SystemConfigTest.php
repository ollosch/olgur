<?php

declare(strict_types=1);

use App\Data\SystemConfig;

test('SystemConfig::fromArray uses defaults for missing keys', function (): void {
    $config = SystemConfig::fromArray([]);

    expect($config->globalRuleNumbers)->toBeFalse()
        ->and($config->tocDepth)->toBe(0)
        ->and($config->coverImage)->toBeNull()
        ->and($config->proofreadThreshold)->toBe(3)
        ->and($config->collapseExamples)->toBeFalse()
        ->and($config->showImages)->toBeTrue()
        ->and($config->hasGlobalRuleNumbers())->toBeFalse()
        ->and($config->proofreadThreshold())->toBe(3);
});

test('SystemConfig::fromArray uses provided values', function (): void {
    $config = SystemConfig::fromArray([
        'global_rule_numbers' => true,
        'toc_depth' => 3,
        'cover_image' => 'https://example.com/cover.jpg',
        'proofread_threshold' => 5,
        'collapse_examples' => true,
        'show_images' => false,
    ]);

    expect($config->globalRuleNumbers)->toBeTrue()
        ->and($config->tocDepth)->toBe(3)
        ->and($config->coverImage)->toBe('https://example.com/cover.jpg')
        ->and($config->proofreadThreshold)->toBe(5)
        ->and($config->collapseExamples)->toBeTrue()
        ->and($config->showImages)->toBeFalse()
        ->and($config->hasGlobalRuleNumbers())->toBeTrue()
        ->and($config->proofreadThreshold())->toBe(5);
});

test('SystemConfig::toArray serialises to the expected shape', function (): void {
    $config = SystemConfig::fromArray([
        'global_rule_numbers' => true,
        'toc_depth' => 2,
        'cover_image' => null,
    ]);

    expect($config->toArray())->toBe([
        'global_rule_numbers' => true,
        'toc_depth' => 2,
        'cover_image' => null,
        'proofread_threshold' => 3,
        'collapse_examples' => false,
        'show_images' => true,
    ]);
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
