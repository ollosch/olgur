<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ModuleDraftChange>
 */
final class ModuleDraftChangeFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'module_id' => Module::factory(),
            'module_version_id' => null,
            'entity_type' => ContentEntityType::Rule,
            'entity_id' => Rule::factory(),
            'change_type' => 'update',
            'classification' => DraftChangeClassification::Semantic,
            'content_before' => ['content' => fake()->paragraph()],
            'content_after' => ['content' => fake()->paragraph()],
            'changed_by' => User::factory(),
            'changed_at' => now(),
        ];
    }
}
