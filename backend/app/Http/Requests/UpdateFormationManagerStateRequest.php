<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Module;
use App\Models\ToolState;
use App\Models\User;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateFormationManagerStateRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', [ToolState::class, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'filled', 'string', 'min:1', 'max:255'],
            'content' => [
                'present',
                'array',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (! is_array($value) || ! array_is_list($value)) {
                        return;
                    }

                    if ($value !== []) {
                        $fail('The content field must be an object.');

                        return;
                    }

                    $raw = $this->isJson() ? json_decode((string) $this->getContent()) : null;
                    if (
                        is_object($raw)
                        && property_exists($raw, 'content')
                        && is_array($raw->content)
                    ) {
                        $fail('The content field must be an object.');
                    }
                },
            ],
        ];
    }
}
