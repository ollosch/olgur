<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\ContentEntityType;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\System;
use App\Services\RuleReferenceValidator;
use App\Services\TreeGuard;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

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
        $parentId = is_string($submittedParentId) ? $submittedParentId : null;

        $term = Rule::unique('index_entries', 'term')
            ->where('module_id', $module->id)
            ->where('parent_id', $parentId);

        if ($ignored instanceof IndexEntry) {
            $term->ignore($ignored);
        }

        return [
            'parent_id' => ['present', 'nullable', 'string', resolve(TreeGuard::class)->parentRule(ContentEntityType::IndexEntry, $module, $ignored?->id)],
            'term' => ['required', 'string', 'max:255', $term],
            'definition' => ['present', 'string', 'max:65535'],
            'notes' => ['present', 'string', 'max:65535'],
            'relations.rule_refs' => ['present', 'array', 'max:500'],
            'relations.rule_refs.*' => ['string', 'max:255'],
            'relations.see_also' => ['present', 'array', 'max:500'],
            'relations.see_also.*' => ['string', 'max:255'],
            'classification' => $this->draftClassificationRule(),
        ];
    }

    /**
     * Reject reversed same-Module ranges in the submitted rule references.
     *
     * @return array<int, callable>
     */
    public function indexEntryReferenceAfter(Module $module): array
    {
        return [
            function (Validator $validator) use ($module): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                /** @var System $system */
                $system = $this->route('system');

                /** @var array<array-key, string> $references */
                $references = $this->input('relations.rule_refs');

                $errors = resolve(RuleReferenceValidator::class)->indexRuleRefErrors(
                    $system,
                    $module,
                    $references,
                );

                foreach ($errors as $index => $message) {
                    $validator->errors()->add('relations.rule_refs.'.$index, $message);
                }
            },
        ];
    }
}
