<?php

declare(strict_types=1);

namespace App\Services;

use App\Actions\PublishModuleVersion;
use App\Enums\DraftChangeClassification;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\System;
use App\Models\User;

final readonly class GameImportVersionPublisher
{
    public function __construct(
        private PublishModuleVersion $publishModuleVersion,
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
            $releaseNotes = $module->draftChanges()
                ->whereNull('module_version_id')
                ->where('classification', DraftChangeClassification::Semantic->value)
                ->get()
                ->map(fn (ModuleDraftChange $change): array => [
                    'entity_type' => $change->entity_type,
                    'entity_id' => $change->entity_id,
                    'note' => 'Included in imported release.',
                ])
                ->unique(fn (array $note): string => $note['entity_type'].':'.$note['entity_id'])
                ->values()
                ->all();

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
