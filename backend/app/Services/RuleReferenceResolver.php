<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Pure rule-reference resolver shared by the broken-link lint and write
 * validation. It owns module/global lookup precedence, case-folded Rule-number
 * lookup, range endpoint resolution, and depth-first document-order validation.
 */
final class RuleReferenceResolver
{
    /** @var array<string, array{id: string, slug: string, active: bool, load_failed: bool, rules: array<string, array{module_id: string, id: string, number: string, active: bool}>, order: array<string, int>}> */
    private array $modulesById = [];

    /** @var array<string, string> */
    private array $moduleIdBySlug = [];

    /** @var array<string, array{module_id: string, id: string, number: string, active: bool}> */
    private array $uniqueGlobal = [];

    /** @var array<string, int> */
    private array $globalCounts = [];

    private ?string $coreModuleId = null;

    private bool $hasReadableRuleLoadFailure = false;

    private function __construct(private readonly bool $globalRuleNumbers) {}

    /**
     * @param  list<array{
     *     id?: string,
     *     slug: string,
     *     is_core: bool,
     *     active?: bool,
     *     load_failed?: bool,
     *     readable?: bool,
     *     rules?: list<array{
     *         id?: string,
     *         number: string,
     *         content?: string,
     *         parent_id?: string|null,
     *         sort_order?: int
     *     }>,
     *     entries?: list<array{term: string, refs: list<string>}>
     * }>  $modules
     */
    public static function forSystem(bool $globalRuleNumbers, array $modules): self
    {
        $resolver = new self($globalRuleNumbers);
        $resolver->build($modules);

        return $resolver;
    }

    /**
     * @param  array{moduleId?: string|null, moduleSlug?: string|null}  $context
     * @return array{
     *     state: string,
     *     reason: string|null,
     *     rule: array{module_id: string, number: string}|null,
     *     range: array{
     *         from: array{module_id: string, number: string}|null,
     *         to: array{module_id: string, number: string}|null
     *     }|null
     * }
     */
    public function resolve(string $reference, array $context = []): array
    {
        $parsed = RuleReferenceParser::parseReference($reference);
        $range = RuleReferenceParser::parseRange($reference);

        if ($range === null) {
            $single = $this->resolveEndpoint($parsed['slug'], $parsed['number'], $context);

            return [
                'state' => $single['state'],
                'reason' => $single['reason'],
                'rule' => $this->target($single['rule']),
                'range' => null,
            ];
        }

        $fromParsed = RuleReferenceParser::parseReference($range['from']);
        $toParsed = RuleReferenceParser::parseReference($range['to']);
        $from = $this->resolveEndpoint($fromParsed['slug'], $fromParsed['number'], $context);
        $to = $this->resolveEndpoint($toParsed['slug'], $toParsed['number'], $context);
        $reason = $from['reason'] ?? $to['reason'];

        if ($from['rule'] !== null && $to['rule'] !== null) {
            $fromRule = $from['rule'];
            $toRule = $to['rule'];

            if ($fromRule['module_id'] !== $toRule['module_id']) {
                $state = 'unavailable';
                $reason = 'invalid_range';
            } else {
                $order = $this->modulesById[$fromRule['module_id']]['order'] ?? [];
                $fromOrder = $order[$fromRule['id']] ?? null;
                $toOrder = $order[$toRule['id']] ?? null;

                if ($fromOrder === null || $toOrder === null) {
                    $state = 'unavailable';
                    $reason = 'invalid_range';
                } elseif ($fromOrder > $toOrder) {
                    $state = 'unavailable';
                    $reason = 'reversed_range';
                } else {
                    $state = $from['state'] === 'inactive' && $to['state'] === 'inactive'
                        ? 'inactive'
                        : 'active';
                    $reason = null;
                }
            }
        } elseif (in_array('error', [$from['state'], $to['state']], true)) {
            $state = 'error';
        } elseif (in_array('unavailable', [$from['state'], $to['state']], true)) {
            $state = 'unavailable';
        } else {
            $state = 'ambiguous';
        }

        return [
            'state' => $state,
            'reason' => $reason,
            'rule' => null,
            'range' => [
                'from' => $this->target($from['rule']),
                'to' => $this->target($to['rule']),
            ],
        ];
    }

    /**
     * @param  list<array{
     *     id?: string,
     *     slug: string,
     *     is_core: bool,
     *     active?: bool,
     *     load_failed?: bool,
     *     readable?: bool,
     *     rules?: list<array{
     *         id?: string,
     *         number: string,
     *         content?: string,
     *         parent_id?: string|null,
     *         sort_order?: int
     *     }>,
     *     entries?: list<array{term: string, refs: list<string>}>
     * }>  $modules
     */
    private function build(array $modules): void
    {
        /** @var array<string, list<array{module_id: string, id: string, number: string, active: bool}>> $globalEntries */
        $globalEntries = [];

        foreach ($modules as $module) {
            $moduleId = $module['id'] ?? $module['slug'];
            $active = $module['active'] ?? true;
            $loadFailed = $module['load_failed'] ?? false;
            $readable = $module['readable'] ?? true;

            if ($module['is_core'] && $this->coreModuleId === null) {
                $this->coreModuleId = $moduleId;
            }

            $this->moduleIdBySlug[$module['slug']] = $moduleId;

            if ($loadFailed && $readable) {
                $this->hasReadableRuleLoadFailure = true;
            }

            $rules = [];
            /** @var list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}> $ruleMetadata */
            $ruleMetadata = [];

            foreach ($module['rules'] ?? [] as $index => $rule) {
                $ruleId = $rule['id'] ?? $rule['number'];
                $key = RuleReferenceParser::normalizeNumber($rule['number']);
                $meta = [
                    'module_id' => $moduleId,
                    'id' => $ruleId,
                    'number' => $rule['number'],
                    'active' => $active,
                ];

                $rules[$key] = $meta;
                $globalEntries[$key][] = $meta;
                $ruleMetadata[] = [
                    'id' => $ruleId,
                    'number' => $rule['number'],
                    'parent_id' => $rule['parent_id'] ?? null,
                    'sort_order' => $rule['sort_order'] ?? 0,
                    'index' => $index,
                ];
            }

            $this->modulesById[$moduleId] = [
                'id' => $moduleId,
                'slug' => $module['slug'],
                'active' => $active,
                'load_failed' => $loadFailed,
                'rules' => $rules,
                'order' => $this->orderFor($ruleMetadata),
            ];
        }

        foreach ($globalEntries as $key => $entries) {
            $this->globalCounts[$key] = count($entries);

            if (count($entries) === 1) {
                $this->uniqueGlobal[$key] = $entries[0];
            }
        }
    }

    /**
     * @param  list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}>  $rules
     * @return array<string, int>
     */
    private function orderFor(array $rules): array
    {
        /** @var list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}> $roots */
        $roots = [];
        /** @var array<string, list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}>> $children */
        $children = [];

        foreach ($rules as $rule) {
            if ($rule['parent_id'] === null) {
                $roots[] = $rule;
            } else {
                $children[$rule['parent_id']][] = $rule;
            }
        }

        $roots = $this->sorted($roots);
        foreach ($children as $parentId => $bucket) {
            $children[$parentId] = $this->sorted($bucket);
        }

        $order = [];
        $stack = array_reverse($roots);

        while ($stack !== []) {
            /** @var array{id: string, number: string, parent_id: string|null, sort_order: int, index: int} $rule */
            $rule = array_pop($stack);

            $order[$rule['id']] = count($order);

            foreach (array_reverse($children[$rule['id']] ?? []) as $child) {
                $stack[] = $child;
            }
        }

        return $order;
    }

    /**
     * @param  list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}>  $rules
     * @return list<array{id: string, number: string, parent_id: string|null, sort_order: int, index: int}>
     */
    private function sorted(array $rules): array
    {
        usort(
            $rules,
            static fn (array $a, array $b): int => ($a['sort_order'] <=> $b['sort_order'])
                ?: ($a['index'] <=> $b['index']),
        );

        return $rules;
    }

    /**
     * @param  array{moduleId?: string|null, moduleSlug?: string|null}  $context
     * @return array{
     *     state: string,
     *     reason: string|null,
     *     rule: array{module_id: string, id: string, number: string, active: bool}|null
     * }
     */
    private function resolveEndpoint(?string $slug, string $number, array $context): array
    {
        $moduleSlug = $slug ?? $context['moduleSlug'] ?? null;

        if ($moduleSlug !== null) {
            $module = $this->moduleBySlug($moduleSlug);

            if ($module === null) {
                return $this->single('unavailable', 'unknown_slug', null);
            }

            $rule = $module['rules'][RuleReferenceParser::normalizeNumber($number)] ?? null;

            if ($rule !== null) {
                return $this->single($this->stateFor($rule), null, $rule);
            }

            return $this->single($module['load_failed'] ? 'error' : 'unavailable', 'unknown_number', null);
        }

        $key = RuleReferenceParser::normalizeNumber($number);

        if ($this->globalRuleNumbers) {
            if (($this->globalCounts[$key] ?? 0) > 1) {
                return $this->single('ambiguous', null, null);
            }

            $rule = $this->uniqueGlobal[$key] ?? null;

            if ($rule !== null) {
                return $this->single($this->stateFor($rule), null, $rule);
            }

            return $this->single($this->hasReadableRuleLoadFailure ? 'error' : 'unavailable', 'unknown_number', null);
        }

        $moduleId = $context['moduleId'] ?? null;

        if ($moduleId === null) {
            return $this->single('unavailable', 'unknown_slug', null);
        }

        $module = $this->modulesById[$moduleId] ?? null;
        $rule = $module !== null ? ($module['rules'][$key] ?? null) : null;

        if ($rule !== null) {
            return $this->single($this->stateFor($rule), null, $rule);
        }

        return $this->single($module !== null && $module['load_failed'] ? 'error' : 'unavailable', 'unknown_number', null);
    }

    /**
     * @return array{
     *     id: string,
     *     slug: string,
     *     active: bool,
     *     load_failed: bool,
     *     rules: array<string, array{module_id: string, id: string, number: string, active: bool}>,
     *     order: array<string, int>
     * }|null
     */
    private function moduleBySlug(string $slug): ?array
    {
        $moduleId = $slug === 'core'
            ? ($this->coreModuleId ?? $this->moduleIdBySlug['core'] ?? null)
            : ($this->moduleIdBySlug[$slug] ?? null);

        if ($moduleId === null) {
            return null;
        }

        return $this->modulesById[$moduleId] ?? null;
    }

    /**
     * @param  array{module_id: string, id: string, number: string, active: bool}  $rule
     */
    private function stateFor(array $rule): string
    {
        return $rule['active'] ? 'active' : 'inactive';
    }

    /**
     * @param  array{module_id: string, id: string, number: string, active: bool}|null  $rule
     * @return array{module_id: string, number: string}|null
     */
    private function target(?array $rule): ?array
    {
        return $rule === null ? null : ['module_id' => $rule['module_id'], 'number' => $rule['number']];
    }

    /**
     * @param  array{module_id: string, id: string, number: string, active: bool}|null  $rule
     * @return array{
     *     state: string,
     *     reason: string|null,
     *     rule: array{module_id: string, id: string, number: string, active: bool}|null
     * }
     */
    private function single(string $state, ?string $reason, ?array $rule): array
    {
        return ['state' => $state, 'reason' => $reason, 'rule' => $rule];
    }
}
