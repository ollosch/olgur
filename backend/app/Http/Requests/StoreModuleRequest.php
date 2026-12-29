<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesModuleConfig;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreModuleRequest extends FormRequest
{
    use ValidatesModuleConfig;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var User $user */
        $user = $this->user();

        return $user->can('create', [Module::class, $system]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var System $system */
        $system = $this->route('system');

        return [
            'slug' => ['required', 'string', 'max:255', 'alpha_dash', Rule::unique('modules', 'slug')->where('system_id', $system->id)],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['present', 'string'],
            ...$this->moduleConfigRules(),
            'is_core' => [
                'required',
                'boolean',
                function (string $attribute, mixed $value, Closure $fail) use ($system): void {
                    if (! $value) {
                        return;
                    }

                    if ($system->modules()->where('is_core', true)->exists()) {
                        $fail('This system already has a core module.');
                    }
                },
            ],
            'sort_order' => ['required', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
