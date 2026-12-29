<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesSystemConfig;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateSystemRequest extends FormRequest
{
    use ValidatesSystemConfig;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', $system);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'slug' => ['required', 'string', 'max:255', Rule::unique('systems', 'slug')->ignore($this->route('system')), 'alpha_dash'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['present', 'string'],
            ...$this->systemConfigRules(),
        ];
    }
}
