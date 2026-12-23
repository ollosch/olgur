<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Models\Module;
use App\Services\TreeGuard;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreIndexEntryRequest extends FormRequest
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

        $parentId = $this->input('parent_id');
        $parentId = is_string($parentId) ? $parentId : null;

        return [
            'parent_id' => ['nullable', 'string', resolve(TreeGuard::class)->parentRule('index_entries', $module)],
            'term' => [
                'required',
                'string',
                Rule::unique('index_entries', 'term')
                    ->where('module_id', $module->id)
                    ->where('parent_id', $parentId),
            ],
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
