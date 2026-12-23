<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ClassifiesDraftChange;
use App\Http\Requests\Concerns\ResolvesTreeDeletionMode;
use Illuminate\Foundation\Http\FormRequest;

final class DeleteIndexEntryRequest extends FormRequest
{
    use ClassifiesDraftChange;
    use ResolvesTreeDeletionMode;

    public function authorize(): bool
    {
        return true;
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
