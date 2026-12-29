<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

final class AmendModuleVersionRequest extends FormRequest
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

        return $user->can('amendLatest', [ModuleVersion::class, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = [
            'entity_type' => ['required', 'string', Rule::in(['rule', 'index_entry', 'game_datum'])],
            'entity_id' => ['required', 'string'],
            'expected_revision' => ['required', 'integer', 'min:0'],
            'content' => ['required', 'array'],
        ];

        return match ($this->input('entity_type')) {
            'rule' => [
                ...$rules,
                'content.content' => ['required', 'string', 'max:65535'],
            ],
            'index_entry' => [
                ...$rules,
                'content.definition' => ['sometimes', 'string', 'max:65535'],
                'content.notes' => ['sometimes', 'string', 'max:65535'],
            ],
            'game_datum' => [
                ...$rules,
                'content.content' => ['required', 'array'],
            ],
            default => $rules,
        };
    }

    /**
     * Reject content with unknown editable keys or no editable index fields.
     *
     * @return array<callable(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $entityType = $this->input('entity_type');
            $content = $this->input('content');

            $allowedFields = match ($entityType) {
                'rule', 'game_datum' => ['content'],
                'index_entry' => ['definition', 'notes'],
                default => null,
            };

            if ($allowedFields === null || ! is_array($content)) {
                return;
            }

            $keys = array_keys($content);

            if (array_diff($keys, $allowedFields) !== []) {
                $validator->errors()->add('content', 'Content contains fields that cannot be edited.');
            }

            if ($entityType === 'index_entry' && array_intersect($keys, $allowedFields) === []) {
                $validator->errors()->add('content', 'Provide at least one editable content field.');
            }
        }];
    }
}
