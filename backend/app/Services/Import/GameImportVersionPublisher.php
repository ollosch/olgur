<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Actions\PublishModuleVersion;
use App\Models\Module;
use App\Models\System;
use App\Models\User;
use App\Services\PendingSemanticGroups;

final readonly class GameImportVersionPublisher
{
    public function __construct(
        private PublishModuleVersion $publishModuleVersion,
        private PendingSemanticGroups $pendingSemanticGroups,
    ) {}

    public function publish(
        string $systemSlug,
        ?User $user,
        bool $createVersion,
        ?string $version,
        ImportReporter $reporter,
    ): bool {
        if (! $createVersion) {
            return true;
        }

        if (! $user instanceof User) {
            $reporter->warn('--create-version requires a valid --user to be the release author; skipping version creation.');

            return true;
        }

        $versionString = $version !== null && $version !== ''
            ? $version
            : '0.1';

        $system = System::query()->where('slug', $systemSlug)->firstOrFail();
        $modules = $system->modules()->get();

        $existingVersions = $modules
            ->filter(fn (Module $module): bool => $module->versions()
                ->where('version_string', $versionString)
                ->exists())
            ->map(fn (Module $module): string => $module->slug)
            ->values()
            ->all();

        if ($existingVersions !== []) {
            $reporter->error(sprintf(
                'Version "%s" already exists for module(s) %s. Choose a different --create-version value.',
                $versionString,
                implode(', ', $existingVersions),
            ));

            return false;
        }

        foreach ($modules as $module) {
            // The importer releases the state it just wrote, not a
            // previously reviewed draft. Carry any pending semantic
            // changes into the version's notes rather than requiring a
            // review that cannot happen inside the import command.
            $releaseNotes = array_values(array_map(
                fn (array $group): array => [
                    'entity_type' => $group['entity_type'],
                    'entity_id' => $group['entity_id'],
                    'note' => 'Included in imported release.',
                ],
                $this->pendingSemanticGroups->forModule($module),
            ));

            $this->publishModuleVersion->execute(
                $module,
                $user,
                $versionString,
                'Created by Importer',
                $module->draft_revision,
                $releaseNotes,
            );
            $reporter->info(sprintf('Released version "%s" for module "%s".', $versionString, $module->slug));
        }

        return true;
    }
}
