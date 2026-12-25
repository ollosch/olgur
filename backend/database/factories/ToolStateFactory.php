<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\Module;
use App\Models\ToolState;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ToolState>
 */
final class ToolStateFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'module_id' => Module::factory(),
            'tool' => ToolState::TOOL_FORMATION_MANAGER,
            'name' => ToolState::DEFAULT_FORMATION_MANAGER_NAME,
            'content' => ['version' => 1, 'sides' => []],
        ];
    }
}
