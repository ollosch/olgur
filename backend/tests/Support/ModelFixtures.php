<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\Module;
use App\Models\System;
use App\Models\User;

final class ModelFixtures
{
    public static function superAdmin(): User
    {
        return User::factory()->superAdmin()->create();
    }

    /**
     * @return array{0: System, 1: Module}
     */
    public static function systemWithModule(): array
    {
        $system = System::factory()->create();
        $module = Module::factory()->for($system)->create();

        return [$system, $module];
    }

    /**
     * @return array{0: System, 1: Module}
     */
    public static function systemWithCoreModule(): array
    {
        $system = System::factory()->create();
        $module = Module::factory()->for($system)->core()->create();

        return [$system, $module];
    }
}
