<?php

declare(strict_types=1);

use App\Services\RuleReferenceParser;

// ── extractReferences ────────────────────────────────────────────────────────

it('extracts parsed references from content', function (): void {
    expect(RuleReferenceParser::extractReferences('See {{L:1.2}} and {{L:core:3.4#Label}}.'))->toBe([
        ['slug' => null, 'number' => '1.2', 'label' => null],
        ['slug' => 'core', 'number' => '3.4', 'label' => 'Label'],
    ]);
});

it('extracts an empty list from content without tokens', function (): void {
    expect(RuleReferenceParser::extractReferences('Plain content.'))->toBe([]);
});

it('trims references and treats an empty label as absent', function (): void {
    expect(RuleReferenceParser::parseReference('  o : O.5.1 #  Label  '))->toBe([
        'slug' => 'o',
        'number' => 'O.5.1',
        'label' => 'Label',
    ])->and(RuleReferenceParser::parseReference(' 1.2 #  '))->toBe([
        'slug' => null,
        'number' => '1.2',
        'label' => null,
    ]);
});

it('normalizes range endpoints and inherits a whole-range qualifier', function (): void {
    expect(RuleReferenceParser::parseRange('  o : O.5.1 - O.5.3 # Range  '))->toBe([
        'from' => 'o:O.5.1',
        'to' => 'o:O.5.3',
    ])->and(RuleReferenceParser::parseRange('o:O.5.1-exp:E.1'))->toBe([
        'from' => 'o:O.5.1',
        'to' => 'exp:E.1',
    ])->and(RuleReferenceParser::parseRange('red-barricades:O.5.1'))->toBeNull();
});

it('case-folds Rule numbers for lookup without changing authored references', function (): void {
    expect(RuleReferenceParser::normalizeNumber('  A.1  '))->toBe('a.1')
        ->and(RuleReferenceParser::parseReference('  a.1  ')['number'])->toBe('a.1');
});
