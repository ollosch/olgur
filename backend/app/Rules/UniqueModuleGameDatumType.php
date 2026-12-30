<?php

declare(strict_types=1);

namespace App\Rules;

use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Translation\PotentiallyTranslatedString;

final readonly class UniqueModuleGameDatumType implements ValidationRule
{
    public function __construct(
        private Module $module,
        private ?GameDatum $ignored = null,
    ) {}

    /**
     * Run the validation rule.
     *
     * @param  Closure(string, ?string=):PotentiallyTranslatedString  $fail
     */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $type = is_string($value) ? GameDataType::tryFrom($value) : null;
        $message = $type?->singletonMessage();

        if ($type === null || $message === null) {
            return;
        }

        $existing = $this->module->gameDatumOfType($type);

        if ($existing instanceof GameDatum && (! $this->ignored instanceof GameDatum || ! $existing->is($this->ignored))) {
            $fail($message);
        }
    }
}
