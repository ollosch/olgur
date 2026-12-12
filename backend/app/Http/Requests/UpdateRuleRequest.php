<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Models\Module;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateRuleRequest extends FormRequest
{
    use ClassifiesDraftChange;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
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

        /** @var Rule $rule */
        $rule = $this->route('rule');

        return [
            'parent_id' => ['nullable', 'string', Rule::exists('rules', 'id')->where('module_id', $module->id)],
            'number' => ['required', 'string', Rule::unique('rules', 'number')->where('module_id', $module->id)->ignore($rule)],
            'title' => ['present', 'string'],
            'content' => ['present', 'string'],
            'sort_order' => ['required', 'integer'],
            'classification' => $this->draftClassificationRule(),
        ];
    }
}
