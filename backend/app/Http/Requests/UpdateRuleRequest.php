<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesRule;
use App\Models\Module;
use App\Models\Rule as RuleModel;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateRuleRequest extends FormRequest
{
    use ValidatesRule;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', [RuleModel::class, $system, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var RuleModel $rule */
        $rule = $this->route('rule');

        return $this->ruleValidationRules($module, $rule);
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var RuleModel $rule */
        $rule = $this->route('rule');

        return $this->ruleReferenceAfter($module, $rule);
    }
}
