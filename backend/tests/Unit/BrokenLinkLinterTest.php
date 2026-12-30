<?php

declare(strict_types=1);

use App\Data\BrokenReference;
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

it('reports nothing when content has no tokens', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'Plain content.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('resolves a bare token in the owning module', function (): void {
    $modules = [
        module('core', ['1.1', '1.2'], [['number' => '1.1', 'content' => 'See {{L:1.2}}.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags a bare token whose number is missing from the owning module', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:9.9}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1);

    $reference = $broken[0];

    expect($reference)->toBeInstanceOf(BrokenReference::class)
        ->and($reference->module)->toBe('core')
        ->and($reference->location)->toBe('1.1')
        ->and($reference->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($reference->reference)->toBe('{{L:9.9}}')
        ->and($reference->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('resolves a bare token across modules when rule numbers are global', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'Core.']]),
        module('expansion', ['2.1'], [['number' => '2.1', 'content' => 'See {{L:1.1}}.']]),
    ];

    expect(BrokenLinkLinter::lint(true, $modules))->toBe([]);
});

it('flags a bare token missing everywhere when rule numbers are global', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:9.9}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(true, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('does not resolve a bare token in another module without global numbers', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'Core.']]),
        module('expansion', ['2.1'], [['number' => '2.1', 'content' => 'See {{L:1.1}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->module)->toBe('expansion')
        ->and($broken[0]->reference)->toBe('{{L:1.1}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('resolves a qualified token with a known slug and number', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'Core.']], isCore: true),
        module('expansion', ['2.1'], [['number' => '2.1', 'content' => 'See {{L:core:1.1}}.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('resolves the core qualifier to the core module even when its slug differs', function (): void {
    $modules = [
        module('bcs', ['1.1'], [['number' => '1.1', 'content' => 'Core.']], [], true),
        module('arracourt', ['3.1'], [['number' => '3.1', 'content' => 'See {{L:core:1.1}}.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('always resolves the core qualifier to the core module over a non-core slugged core', function (): void {
    $modules = [
        module('core', ['9.9'], [['number' => '9.9', 'content' => 'Not core.']]),
        module('bcs', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:core:1.1}}.']], [], true),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags a qualified token whose slug is unknown', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:missing:1.1}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:missing:1.1}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownSlug);
});

it('flags a qualified token whose number is missing from the named module', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:core:9.9}}.']], isCore: true),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:core:9.9}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('resolves a range whose endpoints both exist', function (): void {
    $modules = [
        module('core', ['1.2', '1.3', '1.4'], [['number' => '1.2', 'content' => 'See {{L:1.2-1.4}}.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags a range when an endpoint is missing', function (): void {
    $modules = [
        module('core', ['1.2', '1.3'], [['number' => '1.2', 'content' => 'See {{L:1.2-1.4}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:1.2-1.4}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('flags a qualified range with an unknown slug', function (): void {
    $modules = [
        module('core', ['1.2', '1.4'], [['number' => '1.2', 'content' => 'See {{L:missing:1.2-1.4}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:missing:1.2-1.4}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownSlug);
});

it('preserves a custom label when rendering a broken token', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:9.9#The Rule}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:9.9#The Rule}}');
});

it('resolves index entry rule refs in the owning module', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['1.1']]]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags an index entry rule ref pointing at a missing number', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['9.9']]]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->module)->toBe('core')
        ->and($broken[0]->location)->toBe('Alpha')
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[0]->reference)->toBe('9.9')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('resolves index entry rule refs across modules when rule numbers are global', function (): void {
    $modules = [
        module('core', ['1.1'], []),
        module('expansion', ['2.1'], [], [['term' => 'Beta', 'refs' => ['1.1']]]),
    ];

    expect(BrokenLinkLinter::lint(true, $modules))->toBe([]);
});

it('flags an index entry rule ref in another module without global numbers', function (): void {
    $modules = [
        module('core', ['1.1'], []),
        module('expansion', ['2.1'], [], [['term' => 'Beta', 'refs' => ['1.1']]]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->module)->toBe('expansion')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('resolves a qualified index entry rule ref in the named module', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['core:1.1']]], true),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags a qualified index entry rule ref whose number is missing from the named module', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['core:9.9']]], true),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->module)->toBe('core')
        ->and($broken[0]->location)->toBe('Alpha')
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[0]->reference)->toBe('core:9.9')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('flags a qualified index entry rule ref whose module is unknown', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['missing:1.1']]]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('missing:1.1')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownSlug);
});

it('resolves a qualified index entry range ref when both endpoints exist', function (): void {
    $modules = [
        module('core', ['C.3.3.2', 'C.3.3.3'], [], [['term' => 'TH vs Multi-Levels', 'refs' => ['core:C.3.3.2-C.3.3.3']]], true),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('applies the qualified prefix to both index entry range endpoints', function (): void {
    $modules = [
        module('o', ['O.1', '2'], [], [['term' => 'Alpha', 'refs' => ['o:O.1-2']]]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('reports a qualified index entry rule ref into chapter O as unknown', function (): void {
    $modules = [
        module('core', ['1.1'], [], [['term' => 'Alpha', 'refs' => ['core:O.1.2']]], true),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[0]->reference)->toBe('core:O.1.2')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('reports every broken reference across rules and entries', function (): void {
    $modules = [
        module('core', ['1.1'], [
            ['number' => '1.1', 'content' => 'See {{L:9.9}} and {{L:missing:1.1}}.'],
        ], [
            ['term' => 'Alpha', 'refs' => ['8.8']],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(3);
});

it('resolves an index entry range ref when both endpoints exist', function (): void {
    $modules = [
        module('core', ['C.3.3.2', 'C.3.3.3'], [], [['term' => 'TH vs Multi-Levels', 'refs' => ['C.3.3.2-C.3.3.3']]]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('flags an index entry range ref when an endpoint is missing', function (): void {
    $modules = [
        module('core', ['C.3.3.2'], [], [['term' => 'TH vs Multi-Levels', 'refs' => ['C.3.3.2-C.3.3.3']]]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[0]->reference)->toBe('C.3.3.2-C.3.3.3')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('reports broken rule, index, and range references in every chapter', function (): void {
    $modules = [
        module('core', ['1.1'], [
            ['number' => '1.1', 'content' => 'See {{L:F.9}} and {{L:T.1-T.2}}.'],
        ], [
            ['term' => 'Alpha', 'refs' => ['S.9.9']],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(3)
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[0]->reference)->toBe('{{L:F.9}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::UnknownNumber)
        ->and($broken[1]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[1]->reference)->toBe('{{L:T.1-T.2}}')
        ->and($broken[1]->reason)->toBe(BrokenReferenceReason::UnknownNumber)
        ->and($broken[2]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[2]->reference)->toBe('S.9.9')
        ->and($broken[2]->reason)->toBe(BrokenReferenceReason::UnknownNumber);
});

it('reports a broken reference into chapter C', function (): void {
    $modules = [
        module('core', ['1.1'], [['number' => '1.1', 'content' => 'See {{L:C.9.9}}.']]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->reference)->toBe('{{L:C.9.9}}');
});

it('resolves trimmed labeled and case-folded references locally and globally', function (): void {
    $local = [
        module('core', ['1.1', 'A.1'], [['number' => '1.1', 'content' => 'See {{L:  core : a.1 # Label }}.']], isCore: true),
    ];
    $global = [
        module('core', ['A.1'], [['number' => 'A.1', 'content' => 'See {{L:a.1}}.']]),
    ];

    expect(BrokenLinkLinter::lint(false, $local))->toBe([])
        ->and(BrokenLinkLinter::lint(true, $global))->toBe([]);
});

it('resolves a trimmed labeled range with whole-range prefix propagation', function (): void {
    $modules = [
        module('c', ['C.1', 'C.2'], [
            ['number' => 'C.1', 'content' => 'See {{L: c : C.1 - C.2 # Label }}.'],
        ]),
    ];

    expect(BrokenLinkLinter::lint(false, $modules))->toBe([]);
});

it('reports a reversed same-module rule range token as reversed_range', function (): void {
    $modules = [
        module('core', ['1.1', '1.2'], [
            ['number' => '1.1', 'content' => '', 'sort_order' => 0],
            ['number' => '1.2', 'content' => 'See {{L:1.2-1.1}}.', 'sort_order' => 1],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->module)->toBe('core')
        ->and($broken[0]->location)->toBe('1.2')
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[0]->reference)->toBe('{{L:1.2-1.1}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::ReversedRange);
});

it('reports a reversed same-module index range ref as reversed_range', function (): void {
    $modules = [
        module('core', ['1.1', '1.2'], [
            ['number' => '1.1', 'content' => '', 'sort_order' => 0],
            ['number' => '1.2', 'content' => '', 'sort_order' => 1],
        ], [
            ['term' => 'Alpha', 'refs' => ['1.2-1.1']],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(1)
        ->and($broken[0]->location)->toBe('Alpha')
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[0]->reference)->toBe('1.2-1.1')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::ReversedRange);
});

it('reports cross-module and orphan ranges as invalid_range', function (): void {
    $modules = [
        module('core', ['1.1', '1.9'], [
            ['number' => '1.1', 'content' => '{{L:core:1.1-exp:E.1}} {{L:1.1-1.9}}.', 'sort_order' => 0],
            ['number' => '1.9', 'content' => '', 'parent_id' => 'missing-parent', 'sort_order' => 1],
        ], [
            ['term' => 'Alpha', 'refs' => ['core:1.1-exp:E.1']],
        ], true),
        module('exp', ['E.1']),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(3)
        ->and($broken[0]->reference)->toBe('{{L:core:1.1-exp:E.1}}')
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::InvalidRange)
        ->and($broken[1]->reference)->toBe('{{L:1.1-1.9}}')
        ->and($broken[1]->reason)->toBe(BrokenReferenceReason::InvalidRange)
        ->and($broken[2]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[2]->reason)->toBe(BrokenReferenceReason::InvalidRange);
});

it('reports reversed ranges in every chapter in rules and index refs', function (): void {
    $modules = [
        module('core', ['T.1', 'T.2'], [
            ['number' => 'T.1', 'content' => '', 'sort_order' => 0],
            ['number' => 'T.2', 'content' => 'See {{L:T.2-T.1}}.', 'sort_order' => 1],
        ], [
            ['term' => 'Alpha', 'refs' => ['T.2-T.1']],
        ]),
    ];

    $broken = BrokenLinkLinter::lint(false, $modules);

    expect($broken)->toHaveCount(2)
        ->and($broken[0]->kind)->toBe(BrokenReferenceKind::Rule)
        ->and($broken[0]->reason)->toBe(BrokenReferenceReason::ReversedRange)
        ->and($broken[1]->kind)->toBe(BrokenReferenceKind::Index)
        ->and($broken[1]->reason)->toBe(BrokenReferenceReason::ReversedRange);
});
