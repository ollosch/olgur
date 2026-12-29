<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesModuleConfig;
use App\Models\Module;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateModuleRequest extends FormRequest
{
    use ValidatesModuleConfig;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', $module);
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

        return [
            'slug' => ['required', 'string', 'max:255', 'alpha_dash', Rule::unique('modules', 'slug')->where('system_id', $module->system_id)->ignore($module)],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['present', 'string'],
            ...$this->moduleConfigRules(),
            'sort_order' => ['required', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
