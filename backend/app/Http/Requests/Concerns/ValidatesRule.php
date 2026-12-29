<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\Rule as RuleModel;
use App\Services\TreeGuard;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\Rule;

trait ValidatesRule
{
    use ClassifiesDraftChange;

    /**
     * The shared validation definition for creating or updating a Rule.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function ruleValidationRules(Module $module, ?RuleModel $ignored = null): array
    {
        $number = Rule::unique('rules', 'number')->where('module_id', $module->id);

        if ($ignored instanceof RuleModel) {
            $number->ignore($ignored);
        }

        return [
            'parent_id' => ['present', 'nullable', 'string', resolve(TreeGuard::class)->parentRule(ContentEntityType::Rule, $module, $ignored?->id)],
            'number' => ['required', 'string', 'max:255', $number],
            'title' => ['present', 'string', 'max:255'],
            'content' => ['present', 'string', 'max:65535'],
            'sort_order' => ['required', 'integer'],
            'classification' => $this->draftClassificationRule(),
        ];
    }
}
