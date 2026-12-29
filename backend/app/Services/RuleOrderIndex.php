<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\Rule;
use App\Models\System;

/**
 * Loads a system's Modules and Rules into the shared resolver's contract shape,
 * applying an optional submitted Rule state so validation sees prospective
 * document order and Rule numbers.
 */
final readonly class RuleOrderIndex
{
    /**
     * @param  array{number: string, parent_id: string|null, sort_order: int}|null  $submitted
     */
    public function resolverFor(
        System $system,
        Module $module,
        ?Rule $rule = null,
        ?array $submitted = null,
    ): RuleReferenceResolver {
        $globalRuleNumbers = $system->config?->hasGlobalRuleNumbers() ?? false;

        $modules = array_values($system->modules()
            ->with(['rules:id,module_id,parent_id,number,sort_order'])
            ->get(['id', 'slug', 'is_core', 'sort_order'])
            ->map(function (Module $candidate) use ($module, $rule, $submitted): array {
                /** @var list<array{id: string, number: string, parent_id: string|null, sort_order: int}> $rules */
                $rules = $candidate->rules->map(static fn (Rule $existing): array => [
                    'id' => $existing->id,
                    'number' => $existing->number,
                    'parent_id' => $existing->parent_id,
                    'sort_order' => $existing->sort_order,
                ])->values()->all();

                if ($candidate->id === $module->id && $submitted !== null) {
                    if ($rule instanceof Rule) {
                        foreach ($rules as $index => $existing) {
                            if ($existing['id'] === $rule->id) {
                                $rules[$index] = [
                                    'id' => $rule->id,
                                    'number' => $submitted['number'],
                                    'parent_id' => $submitted['parent_id'],
                                    'sort_order' => $submitted['sort_order'],
                                ];

                                break;
                            }
                        }
                    } else {
                        $rules[] = [
                            'id' => 'prospective-rule',
                            'number' => $submitted['number'],
                            'parent_id' => $submitted['parent_id'],
                            'sort_order' => $submitted['sort_order'],
                        ];
                    }
                }

                return [
                    'id' => $candidate->id,
                    'slug' => $candidate->slug,
                    'is_core' => $candidate->is_core,
                    'rules' => $rules,
                ];
            })
            ->all());

        return RuleReferenceResolver::forSystem($globalRuleNumbers, $modules);
    }
}
