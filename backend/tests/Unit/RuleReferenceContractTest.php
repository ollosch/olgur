<?php

declare(strict_types=1);

use App\Services\BrokenLinkLinter;
use App\Services\RuleReferenceParser;
use App\Services\RuleReferenceResolver;

/**
 * @return array<string, mixed>
 */
function ruleReferenceContractFixture(): array
{
    static $fixture = null;

    if ($fixture === null) {
        $decoded = json_decode(
            (string) file_get_contents(__DIR__.'/../fixtures/rule-reference-contract.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );

        expect($decoded)->toBeArray();

        /** @var array<string, mixed> $decoded */
        $fixture = $decoded;
    }

    return $fixture;
}

/**
 * @param  array{global_rule_numbers: bool, modules: list<array<string, mixed>>}  $system
 */
function contractResolver(array $system): RuleReferenceResolver
{
    return RuleReferenceResolver::forSystem($system['global_rule_numbers'], $system['modules']);
}

/**
 * @param  array{module_id?: string, module_slug?: string}  $context
 * @return array{moduleId: string|null, moduleSlug: string|null}
 */
function contractContext(array $context): array
{
    return [
        'moduleId' => $context['module_id'] ?? null,
        'moduleSlug' => $context['module_slug'] ?? null,
    ];
}

it('parses and normalizes every shared contract vector', function (): void {
    $fixture = ruleReferenceContractFixture();
    /** @var list<array{name: string, input: string, slug: string|null, number: string, label: string|null, range: array{from: string, to: string}|null}> $vectors */
    $vectors = $fixture['parse'];

    foreach ($vectors as $vector) {
        $parsed = RuleReferenceParser::parseReference($vector['input']);

        expect([
            'slug' => $parsed['slug'],
            'number' => $parsed['number'],
            'label' => $parsed['label'],
            'range' => RuleReferenceParser::parseRange($vector['input']),
        ])->toBe([
            'slug' => $vector['slug'],
            'number' => $vector['number'],
            'label' => $vector['label'],
            'range' => $vector['range'],
        ], $vector['name']);
    }
});

it('normalizes Rule numbers with shared case folding vectors', function (): void {
    $fixture = ruleReferenceContractFixture();
    /** @var list<array{input: string, key: string}> $vectors */
    $vectors = $fixture['number_keys'];

    foreach ($vectors as $vector) {
        expect(RuleReferenceParser::normalizeNumber($vector['input']))->toBe($vector['key']);
    }
});

it('resolves every shared contract resolution vector', function (): void {
    $fixture = ruleReferenceContractFixture();
    /** @var array<string, array{global_rule_numbers: bool, modules: list<array<string, mixed>>}> $systems */
    $systems = $fixture['systems'];
    /** @var list<array{name: string, system: string, reference: string, context: array{module_id?: string, module_slug?: string}, expected: array<string, mixed>}> $vectors */
    $vectors = $fixture['resolve'];

    $resolvers = [];
    foreach ($vectors as $vector) {
        $resolvers[$vector['system']] ??= contractResolver($systems[$vector['system']]);

        $resolution = $resolvers[$vector['system']]->resolve(
            $vector['reference'],
            contractContext($vector['context']),
        );

        expect($resolution)->toBe($vector['expected'], $vector['name']);
    }
});

it('classifies every shared contract lint vector', function (): void {
    $fixture = ruleReferenceContractFixture();
    /** @var list<string> $ignoredChapters */
    $ignoredChapters = $fixture['ignored_chapters'];

    expect(BrokenLinkLinter::ignoredChapters())->toBe($ignoredChapters);

    /** @var array<string, array{global_rule_numbers: bool, modules: list<array<string, mixed>>}> $systems */
    $systems = $fixture['systems'];
    /** @var list<array{name: string, system: string, reference: string, context: array{module_id?: string, module_slug?: string}, ignored: bool, reason: string|null}> $vectors */
    $vectors = $fixture['lint'];

    $resolvers = [];
    foreach ($vectors as $vector) {
        $resolvers[$vector['system']] ??= contractResolver($systems[$vector['system']]);

        $range = RuleReferenceParser::parseRange($vector['reference']);
        $from = $range !== null
            ? RuleReferenceParser::parseReference($range['from'])['number']
            : RuleReferenceParser::parseReference($vector['reference'])['number'];
        $chapter = mb_strtoupper(mb_substr($from, 0, 1));
        $ignored = in_array($chapter, $ignoredChapters, true);

        expect($ignored)->toBe($vector['ignored'], $vector['name']);

        $resolution = $resolvers[$vector['system']]->resolve(
            $vector['reference'],
            contractContext($vector['context']),
        );

        expect($ignored ? null : $resolution['reason'])->toBe($vector['reason'], $vector['name']);
    }
});
