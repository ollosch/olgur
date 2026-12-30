<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ResolvesProofreadEntity;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class DeleteProofreadRequest extends FormRequest
{
    use ResolvesProofreadEntity;

    /**
     * The proofread target is carried in the route, not the body.
     */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'entity_type' => $this->route('entity_type'),
            'entity_id' => $this->route('entity_id'),
        ]);
    }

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

        $proofread = Proofread::query()
            ->where('system_id', $system->id)
            ->where('entity_type', $this->string('entity_type')->toString())
            ->where('entity_id', $this->string('entity_id')->toString())
            ->where('user_id', $user->id)
            ->first();

        if (! $proofread instanceof Proofread) {
            return $user->can('viewAny', [Proofread::class, $system]);
        }

        return $user->can('delete', [Proofread::class, $proofread, $system, $module]);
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
