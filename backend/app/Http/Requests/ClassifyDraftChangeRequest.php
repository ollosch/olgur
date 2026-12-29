<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class ClassifyDraftChangeRequest extends FormRequest
{
    use ClassifiesDraftChange;

    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('delete', [GameDatum::class, $system, $module]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return ['classification' => $this->draftClassificationRule()];
    }
}
