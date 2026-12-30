<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ResolvesProofreadEntity;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class StoreProofreadRequest extends FormRequest
{
    use ResolvesProofreadEntity;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var User $user */
        $user = $this->user();

        $module = $this->proofreadTargetModule();

        if (! $module instanceof Module || $module->system_id !== $system->id) {
            return $user->can('viewAny', [Proofread::class, $system]);
        }

        return $user->can('create', [Proofread::class, $system, $module]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return $this->proofreadEntityRules();
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return $this->proofreadEntityAfter();
    }
}
