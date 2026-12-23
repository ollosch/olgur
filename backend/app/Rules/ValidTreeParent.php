<?php

declare(strict_types=1);

namespace App\Rules;

use App\Models\Module;
use App\Services\TreeGuard;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Translation\PotentiallyTranslatedString;

final readonly class ValidTreeParent implements ValidationRule
{
    public function __construct(
        private TreeGuard $treeGuard,
        private string $table,
        private Module $module,
        private ?string $recordId = null,
    ) {}

    /**
     * Run the validation rule.
     *
     * @param  Closure(string, ?string=):PotentiallyTranslatedString  $fail
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (is_string($value) && ! $this->treeGuard->allowsParent($this->table, $this->module, $value, $this->recordId)) {
            $fail('The selected parent is not valid for this tree.');
        }
    }
}
