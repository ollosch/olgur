<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Data\SystemConfig;
use App\Models\System;
use Illuminate\Contracts\Validation\ValidationRule;

trait ValidatesSystemConfig
{
    /**
     * The shared whole-object validation definition for System configuration.
     *
     * Omitted typed keys are allowed and normalised to SystemConfig defaults;
     * unknown keys and malformed values are rejected.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    protected function systemConfigRules(): array
    {
        return [
            'config' => ['present', 'array:global_rule_numbers,toc_depth,cover_image,proofread_threshold,collapse_examples,show_images'],
            'config.global_rule_numbers' => ['sometimes', 'boolean'],
            'config.toc_depth' => ['sometimes', 'integer', 'min:1'],
            'config.cover_image' => ['sometimes', 'nullable', 'string', 'url:http,https'],
            'config.proofread_threshold' => ['sometimes', 'integer', 'min:1'],
            'config.collapse_examples' => ['sometimes', 'boolean'],
            'config.show_images' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Build the validated System write payload with a complete typed config.
     *
     * When updating, immutable keys are always taken from the stored config so
     * callers cannot change them through update requests. The slug is
     * create-only, so update payloads never include it.
     *
     * @return array<string, mixed>
     */
    public function systemPayload(?System $system = null): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        /** @var array<string, mixed> $config */
        $config = is_array($validated['config'] ?? null) ? $validated['config'] : [];

        if ($system instanceof System) {
            unset($validated['slug']);
            $config['global_rule_numbers'] = $system->config instanceof SystemConfig && $system->config->globalRuleNumbers;
        }

        $validated['config'] = SystemConfig::fromArray($config)->toArray();

        return $validated;
    }
}
