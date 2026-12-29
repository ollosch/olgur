<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\Rule;
use App\Models\System;

/**
 * Validates Rule and Index-entry range references against the shared
 * rule-reference contract. Only inverted same-Module ranges are rejected;
 * unresolved, cross-Module, and orphan references remain saveable.
 */
final readonly class RuleReferenceValidator
{
    public function __construct(private RuleOrderIndex $orderIndex) {}

    /**
     * @param  array{number: string, parent_id: string|null, sort_order: int}|null  $submitted
     * @return list<string>
     */
    public function ruleContentErrors(
        System $system,
        Module $module,
        string $content,
        ?Rule $rule = null,
        ?array $submitted = null,
    ): array {
        $resolver = $this->orderIndex->resolverFor($system, $module, $rule, $submitted);
        $errors = [];

        foreach (RuleReferenceParser::extractReferenceKeys($content) as $reference) {
            $message = $this->reversedRangeMessage($resolver, $reference, $module->id);

            if ($message !== null) {
                $errors[] = $message;
            }
        }

        return $errors;
    }

    /**
     * @param  array<array-key, string>  $references
     * @return array<array-key, string> error messages keyed by reference index
     */
    public function indexRuleRefErrors(
        System $system,
        Module $module,
        array $references,
    ): array {
        $resolver = $this->orderIndex->resolverFor($system, $module);
        $errors = [];

        foreach ($references as $index => $reference) {
            $message = $this->reversedRangeMessage($resolver, $reference, $module->id);

            if ($message !== null) {
                $errors[$index] = $message;
            }
        }

        return $errors;
    }

    private function reversedRangeMessage(
        RuleReferenceResolver $resolver,
        string $reference,
        string $moduleId,
    ): ?string {
        $resolution = $resolver->resolve($reference, ['moduleId' => $moduleId]);

        if ($resolution['reason'] !== 'reversed_range') {
            return null;
        }

        $parsed = RuleReferenceParser::parseReference($reference);
        $range = RuleReferenceParser::parseRange($reference);
        assert($range !== null);
        $from = RuleReferenceParser::parseReference($range['from'])['number'];
        $to = RuleReferenceParser::parseReference($range['to'])['number'];
        $authoredRange = ($parsed['slug'] === null ? '' : $parsed['slug'].':').$parsed['number'];

        return sprintf(
            'Rule range "%s" is reversed: %s comes after %s in document order.',
            $authoredRange,
            $from,
            $to,
        );
    }
}
