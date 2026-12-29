<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesSystemConfig;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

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
            'name' => ['required', 'string', 'max:255'],
            'description' => ['present', 'string'],
            ...$this->systemConfigRules(),
        ];
    }
}
