<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\ContentEntityType;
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
            'entity_type' => ['required', 'string', Rule::enum(ContentEntityType::class)],
            'entity_id' => ['required', 'string'],
            'expected_revision' => ['required', 'integer', 'min:0'],
            'content' => ['required', 'array'],
        ];

        $entityType = $this->contentEntityType();

        if (! $entityType instanceof ContentEntityType) {
            return $rules;
        }

        return [
            ...$rules,
            ...$this->backEditFieldRules($entityType),
        ];
    }

    /**
     * Reject content with unknown editable keys or no editable fields.
     *
     * @return array<callable(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $entityType = $this->contentEntityType();
            $content = $this->input('content');

            if (! $entityType instanceof ContentEntityType || ! is_array($content)) {
                return;
            }

            $allowedFields = array_keys($entityType->backEditFields());
            $keys = array_keys($content);

            if (array_diff($keys, $allowedFields) !== []) {
                $validator->errors()->add('content', 'Content contains fields that cannot be edited.');

                return;
            }

            if (array_intersect($keys, $allowedFields) === []) {
                $validator->errors()->add('content', 'Provide at least one editable content field.');
            }
        }];
    }

    private function contentEntityType(): ?ContentEntityType
    {
        $entityType = $this->input('entity_type');

        return is_string($entityType) ? ContentEntityType::tryFrom($entityType) : null;
    }

    /**
     * Validation rules for the descriptor-declared back-edit fields.
     *
     * @return array<string, array<int, string>>
     */
    private function backEditFieldRules(ContentEntityType $entityType): array
    {
        $rules = [];

        foreach ($entityType->backEditFields() as $field => $type) {
            $rules['content.'.$field] = match ($type) {
                'string' => ['sometimes', 'string', 'max:65535'],
                'array' => ['sometimes', 'array'],
            };
        }

        return $rules;
    }
}
