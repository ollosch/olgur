<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Http\Requests\Concerns\ResolvesTreeDeletionMode;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\System;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

final class DeleteContentRequest extends FormRequest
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

        /** @var Rule|IndexEntry $target */
        $target = $this->route('rule') ?? $this->route('index_entry');

        return $user->can('delete', [$target::class, $system, $module]);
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
