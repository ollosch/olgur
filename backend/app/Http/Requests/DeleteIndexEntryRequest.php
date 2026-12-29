<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Http\Requests\Concerns\ResolvesTreeDeletionMode;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class DeleteIndexEntryRequest extends FormRequest
{
    use ClassifiesDraftChange;
    use ResolvesTreeDeletionMode;

    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var Module $module */
        $module = $this->route('module');

        /** @var User $user */
        $user = $this->user();

        return $user->can('delete', [IndexEntry::class, $system, $module]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'mode' => $this->deletionModeRules(),
            'classification' => $this->draftClassificationRule(),
        ];
    }
}
