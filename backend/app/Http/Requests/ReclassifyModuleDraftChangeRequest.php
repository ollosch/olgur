<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ReclassifyModuleDraftChangeRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', [ModuleDraftChange::class, $system, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'classification' => ['required', Rule::enum(DraftChangeClassification::class)],
        ];
    }
}
