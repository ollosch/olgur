<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreModuleVersionRequest extends FormRequest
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

        return $user->can('create', [ModuleVersion::class, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $module = $this->route('module');
        $moduleId = $module instanceof Module ? $module->id : null;

        return [
            'version_string' => [
                'required',
                'string',
                'max:255',
                Rule::unique('module_versions', 'version_string')->where('module_id', $moduleId),
            ],
            'notes' => ['present', 'string', 'max:65535'],
            'expected_draft_revision' => ['required', 'integer', 'min:0'],
            'release_notes' => ['present', 'array'],
            'release_notes.*.entity_type' => ['required', 'string', Rule::enum(ContentEntityType::class)],
            'release_notes.*.entity_id' => ['required', 'string'],
            'release_notes.*.note' => ['present', 'string', 'max:65535'],
        ];
    }
}
