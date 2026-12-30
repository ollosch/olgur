<?php

declare(strict_types=1);

use App\Enums\BrokenReferenceKind;
use App\Enums\BrokenReferenceReason;
use App\Services\BrokenLinkLinter;

/**
 * @param  list<string>  $numbers
 * @param  list<array{number: string, content?: string, parent_id?: string|null, sort_order?: int}>  $rules
 * @param  list<array{term: string, refs: list<string>}>  $entries
 * @return array{slug: string, is_core: bool, rules: list<array{number: string, content?: string, parent_id?: string|null, sort_order?: int}>, entries: list<array{term: string, refs: list<string>}>}
 */
function module(
    string $slug,
    array $numbers,
    array $rules = [],
    array $entries = [],
    bool $isCore = false,
): array {
    $merged = [];
    foreach ($rules as $rule) {
        $merged[$rule['number']] = $rule;
    }

    foreach ($numbers as $number) {
        $merged[$number] ??= ['number' => $number, 'content' => ''];
    }

    return [
        'slug' => $slug,
        'is_core' => $isCore,
        'rules' => array_values($merged),
        'entries' => $entries,
    ];
}

it('reports broken rule tokens and resolved or broken index entry refs', function (): void {
    $modules = [
        module('core', ['1.1', '1.2'], [
            ['number' => '1.1', 'content' => 'See {{L:9.9#The Rule}} and {{L:missing:1.1}}.'],
            ['number' => '1.2', 'content' => 'See {{L:1.1}}.'],
        ], [
            ['term' => 'Alpha', 'refs' => ['1.1', '8.8']],
        ], true),
        module('expansion', ['2.1'], [], [
            ['term' => 'Beta', 'refs' => ['core:1.1']],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(3)
        ->and($broken[0]->module)->toBe('core')
        ->and($broken[0]->location)->toBe('1.1')
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[0]->reference)->toBe('{{L:9.9#The Rule}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber)
        ->and($broken[1]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[1]->reason)->toBe(BrokenReferenceReason::UnknownSlug)
        ->and($broken[2]->module)->toBe('core')
        ->and($broken[2]->location)->toBe('Alpha')
        ->and($broken[2]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[2]->reference)->toBe('8.8')
        ->and($broken[2]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});
