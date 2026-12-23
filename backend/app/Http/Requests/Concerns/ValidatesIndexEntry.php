<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Models\IndexEntry;
use App\Models\Module;
use App\Services\TreeGuard;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\Rule;

trait ValidatesIndexEntry
{
    use ClassifiesDraftChange;

    /**
     * The shared validation definition for creating or updating an Index entry.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function indexEntryValidationRules(Module $module, ?IndexEntry $ignored = null): array
    {
        $submittedParentId = $this->input('parent_id');
        $parentId = $this->has('parent_id')
            ? (is_string($submittedParentId) ? $submittedParentId : null)
            : $ignored?->parent_id;

        $term = Rule::unique('index_entries', 'term')
            ->where('module_id', $module->id)
            ->where('parent_id', $parentId);

        if ($ignored instanceof IndexEntry) {
            $term->ignore($ignored);
        }

        return [
            'parent_id' => ['nullable', 'string', resolve(TreeGuard::class)->parentRule('index_entries', $module, $ignored?->id)],
            'term' => ['required', 'string', $term],
            'definition' => ['present', 'string'],
            'notes' => ['present', 'string'],
            'relations.rule_refs' => ['present', 'array'],
            'relations.rule_refs.*' => ['string'],
            'relations.see_also' => ['present', 'array'],
            'relations.see_also.*' => ['string'],
            'classification' => $this->draftClassificationRule(),
        ];
    }
}
