<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Data\ModuleConfig;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

trait ValidatesModuleConfig
{
    /**
     * The shared whole-object validation definition for Module configuration.
     *
     * Module configuration retains arbitrary keys, but the config must be an
     * object and the typed cover_image key is validated when present.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function moduleConfigRules(): array
    {
        return [
            'config' => [
                'present',
                'array',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (is_array($value) && $value !== [] && array_is_list($value)) {
                        $fail('The config field must be an object.');
                    }
                },
            ],
            'config.*' => [],
            'config.cover_image' => ['sometimes', 'nullable', 'string', 'url:http,https'],
        ];
    }

    /**
     * Build the validated Module write payload with its complete config object.
     *
     * @return array<string, mixed>
     */
    public function modulePayload(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        /** @var array<string, mixed> $config */
        $config = is_array($validated['config'] ?? null) ? $validated['config'] : [];

        $validated['config'] = ModuleConfig::fromArray($config)->toArray();

        return $validated;
    }
}
