<?php

declare(strict_types=1);

use App\Enums\BrokenReferenceReason;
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

/**
 * @param  array{global_rule_numbers: bool, modules: list<array<string, mixed>>}  $system
 * @return list<array{
 *     id: string,
 *     slug: string,
 *     is_core: bool,
 *     rules: list<array{id: string, number: string, content: string, parent_id: string|null, sort_order: int}>,
 *     entries: list<array{term: string, refs: list<string>}>
 * }>
 */
function contractLintModulesFor(array $system, string $contextModuleId, string $reference): array
{
    $modules = [];

    foreach ($system['modules'] as $module) {
        $moduleId = (string) ($module['id'] ?? $module['slug']);
        $rules = [];

        foreach (is_array($module['rules'] ?? null) ? $module['rules'] : [] as $rule) {
            if (! is_array($rule)) {
                continue;
            }

            $rules[] = [
                'id' => (string) ($rule['id'] ?? $rule['number']),
                'number' => (string) $rule['number'],
                'content' => '',
                'parent_id' => is_string($rule['parent_id'] ?? null) ? $rule['parent_id'] : null,
                'sort_order' => (int) ($rule['sort_order'] ?? 0),
            ];
        }

        if ($moduleId === $contextModuleId) {
            if ($rules === []) {
                $rules[] = [
                    'id' => 'lint-context',
                    'number' => 'LINT',
                    'content' => '',
                    'parent_id' => null,
                    'sort_order' => 0,
                ];
            }

            $rules[0]['content'] = '{{L:'.$reference.'}}';
        }

        $modules[] = [
            'id' => $moduleId,
            'slug' => (string) $module['slug'],
            'is_core' => (bool) $module['is_core'],
            'rules' => $rules,
            'entries' => [],
        ];
    }

    return $modules;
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

it('classifies every shared contract lint vector through the linter', function (): void {
    $fixture = ruleReferenceContractFixture();
    /** @var list<string> $ignoredChapters */
    $ignoredChapters = $fixture['ignored_chapters'];

    expect(BrokenLinkLinter::ignoredChapters())->toBe($ignoredChapters);

    /** @var array<string, array{global_rule_numbers: bool, modules: list<array<string, mixed>>}> $systems */
    $systems = $fixture['systems'];
    /** @var list<array{name: string, system: string, reference: string, context: array{module_id?: string, module_slug?: string}, ignored: bool, reason: string|null}> $vectors */
    $vectors = $fixture['lint'];

    foreach ($vectors as $vector) {
        $system = $systems[$vector['system']];
        $context = $vector['context'];
        $contextModuleId = $context['module_id'] ?? null;

        if ($contextModuleId === null && isset($context['module_slug'])) {
            foreach ($system['modules'] as $module) {
                if (($module['slug'] ?? null) === $context['module_slug']) {
                    $contextModuleId = (string) ($module['id'] ?? $module['slug']);
                    break;
                }
            }
        }

        if ($contextModuleId === null && isset($system['modules'][0])) {
            $contextModuleId = (string) ($system['modules'][0]['id'] ?? $system['modules'][0]['slug']);
        }

        if ($contextModuleId === null) {
            throw new RuntimeException('Lint vector requires a module to host the reference: '.$vector['name']);
        }

        $modules = contractLintModulesFor($system, $contextModuleId, $vector['reference']);
        $broken = BrokenLinkLinter::lint($system['global_rule_numbers'], $modules);

        if ($vector['ignored'] || $vector['reason'] === null) {
            expect($broken)->toBe([], $vector['name']);
        } else {
            expect($broken)->toHaveCount(1, $vector['name'])
                ->and($broken[0]->reason)->toBe(BrokenReferenceReason::from($vector['reason']), $vector['name']);
        }
    }
});
