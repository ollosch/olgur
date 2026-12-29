<?php

declare(strict_types=1);

namespace App\Actions;

use App\Data\BrokenReference;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use App\Services\BrokenLinkLinter;
use App\Services\ContentAuthorization;

/**
 * Loads a system's draft content and runs the broken-link lint over it.
 *
 * The lint itself is a pure function ({@see BrokenLinkLinter}); this action is
 * responsible only for loading the system's modules, rules, and index entries
 * and describing them in the shape the linter expects. When a viewer is given,
 * only Modules whose Draft content that viewer may read are scanned; hidden
 * Modules still contribute their slugs and rule numbers for reference
 * resolution without exposing their content.
 */
final readonly class ScanBrokenLinks
{
    public function __construct(private ContentAuthorization $contentAuthorization) {}

    /**
     * @return list<BrokenReference>
     */
    public function execute(System $system, ?User $viewer = null): array
    {
        $globalRuleNumbers = $system->config?->hasGlobalRuleNumbers() ?? false;

        $viewableModuleIds = $viewer instanceof User
            ? $this->contentAuthorization
                ->viewableDraftModules($system, $viewer)
                ->pluck('id')
                ->all()
            : null;

        /** @var list<array{id: string, slug: string, is_core: bool, rules: list<array{id: string, number: string, content: string, parent_id: string|null, sort_order: int}>, entries: list<array{term: string, refs: list<string>}>}> $modules */
        $modules = $system->modules()
            ->with(['rules', 'indexEntries'])
            ->get()
            ->map(function (Module $module) use ($viewableModuleIds): array {
                $viewable = $viewableModuleIds === null || in_array($module->id, $viewableModuleIds, true);

                return [
                    'id' => $module->id,
                    'slug' => $module->slug,
                    'is_core' => $module->is_core,
                    'rules' => $module->rules->map(fn (Rule $rule): array => [
                        'id' => $rule->id,
                        'number' => $rule->number,
                        'content' => $viewable ? $rule->content : '',
                        'parent_id' => $rule->parent_id,
                        'sort_order' => $rule->sort_order,
                    ])->all(),
                    'entries' => $viewable
                        ? $module->indexEntries->map(fn (IndexEntry $entry): array => [
                            'term' => $entry->term,
                            'refs' => $this->ruleRefs($entry),
                        ])->all()
                        : [],
                ];
            })
            ->values()
            ->all();

        return BrokenLinkLinter::lint($globalRuleNumbers, $modules);
    }

    /**
     * @return list<string>
     */
    private function ruleRefs(IndexEntry $entry): array
    {
        $ruleRefs = $entry->relations['rule_refs'] ?? null;

        if (! is_array($ruleRefs)) {
            return [];
        }

        /** @var list<string> $refs */
        $refs = array_values(array_filter($ruleRefs, is_string(...)));

        return $refs;
    }
}
