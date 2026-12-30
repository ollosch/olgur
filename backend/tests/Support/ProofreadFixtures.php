<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Actions\PublishModuleVersion;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\User;
use Illuminate\Support\Str;

final class ProofreadFixtures
{
    /**
     * Publish a fresh Released snapshot of the Module's current Draft content.
     *
     * @param  array<int, array{entity_type: string, entity_id: string, note: string}>  $releaseNotes
     */
    public static function release(Module $module, array $releaseNotes = []): ModuleVersion
    {
        $module->refresh();

        return resolve(PublishModuleVersion::class)->execute(
            $module,
            User::factory()->create(),
            '1.0.'.Str::lower((string) Str::ulid()),
            '',
            $module->draft_revision,
            $releaseNotes,
        );
    }
}
