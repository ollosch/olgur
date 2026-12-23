<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesIndexEntry;
use App\Models\IndexEntry;
use App\Models\Module;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateIndexEntryRequest extends FormRequest
{
    use ValidatesIndexEntry;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var Module $module */
        $module = $this->route('module');

        /** @var IndexEntry $indexEntry */
        $indexEntry = $this->route('index_entry');

        return $this->indexEntryValidationRules($module, $indexEntry);
    }
}
