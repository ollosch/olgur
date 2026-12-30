<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Data\GameImportOptions;
use App\Data\SystemConfig;
use App\Models\Module;
use App\Models\ModuleDraftChange;
use App\Models\ModuleVersion;
use App\Models\System;
use App\Services\RuleNumberIntegrity;
use DomainException;
use Illuminate\Support\Facades\DB;

final readonly class GameImporter
{
    public function __construct(
        private GameImportManifestLoader $manifestLoader,
        private GameImportCoreReconciler $coreReconciler,
        private GameImportModuleProcessor $moduleProcessor,
        private GameImportUserProvisioner $userProvisioner,
        private GameImportVersionPublisher $versionPublisher,
        private RuleNumberIntegrity $ruleNumberIntegrity,
    ) {}

    public function execute(
        string $path,
        GameImportOptions $options,
        ImportReporter $reporter,
    ): bool {
        if (app()->isProduction()) {
            $reporter->error('import:game is disabled in production.');

            return false;
        }

        $freshWithVersions = $options->freshWithVersions;
        $fresh = $options->fresh || $freshWithVersions;

        try {
            $manifest = $this->manifestLoader->load($path);

            DB::transaction(function () use (
                $manifest,
                $fresh,
                $freshWithVersions,
                $reporter,
            ): void {
                // The first statement is a locking read. In REPEATABLE-READ a
                // locking read sees the latest committed row, whereas an
                // ordinary SELECT here would pin an older snapshot before the
                // System lock is acquired.
                $system = System::query()
                    ->where('slug', $manifest->systemSlug)
                    ->lockForUpdate()
                    ->first();

                $isNewSystem = false;

                if ($system === null) {
                    $system = System::query()->create([
                        'slug' => $manifest->systemSlug,
                        'name' => $manifest->systemName,
                        'config' => SystemConfig::fromArray([
                            'global_rule_numbers' => $manifest->globalRuleNumbers,
                            'toc_depth' => $manifest->tocDepth,
                        ]),
                    ]);
                    $isNewSystem = true;
                }

                // Serialize every Rule-number writer for this System before
                // validating or writing content. Concurrent imports, releases,
                // and draft Rule writes share this row lock.
                $system = $this->ruleNumberIntegrity->lockSystem($system);

                if (! $isNewSystem) {
                    $config = $system->config instanceof SystemConfig
                        ? $system->config->toArray()
                        : SystemConfig::fromArray([])->toArray();
                    $config['toc_depth'] = $manifest->tocDepth;
                    $system->config = SystemConfig::fromArray($config);
                    $system->save();
                }

                $usesGlobalRuleNumbers = $system->config instanceof SystemConfig
                    && $system->config->globalRuleNumbers;

                $reporter->line(sprintf('System: %s (%s)', $system->name, $system->slug));

                if ($freshWithVersions) {
                    $moduleIds = $system->modules()->pluck('id')->all();

                    if ($moduleIds !== []) {
                        ModuleVersion::query()->whereIn('module_id', $moduleIds)->delete();
                        ModuleDraftChange::query()->whereIn('module_id', $moduleIds)->delete();
                        Module::query()->whereIn('id', $moduleIds)->update(['draft_revision' => 0]);
                        $reporter->info('Deleted existing released versions, snapshots, and pending draft changes.');
                    }
                }

                $coreModule = $this->coreReconciler->reconcile($system, $manifest, $reporter);

                foreach ($manifest->modules as $sortOrder => $moduleDef) {
                    $module = $this->moduleProcessor->process(
                        $system,
                        $moduleDef,
                        $sortOrder,
                        $manifest,
                        $fresh,
                        $reporter,
                    );

                    if ($module instanceof Module && $module->is_core && ! $coreModule instanceof Module) {
                        $coreModule = $module;
                    }
                }

                // Every path through the module loop above guarantees a core exists.
                assert($coreModule instanceof Module);

                if ($usesGlobalRuleNumbers) {
                    $this->assertNoGlobalRuleNumberConflicts($system);
                }
            }, 3);
        } catch (DomainException $domainException) {
            $reporter->error($domainException->getMessage());

            return false;
        }

        $reporter->info('Import complete.');

        $user = $this->userProvisioner->provision($options->userEmail, $manifest->systemSlug, $reporter);

        return $this->versionPublisher->publish(
            $manifest->systemSlug,
            $user,
            $options->createVersion,
            $options->version,
            $reporter,
        );
    }

    /**
     * Verify the actual inserted state before commit so a changed input file
     * cannot bypass the duplicate guard.
     */
    private function assertNoGlobalRuleNumberConflicts(System $system): void
    {
        $conflicts = $this->ruleNumberIntegrity->duplicateNumbersForSystem($system);

        if ($conflicts !== []) {
            throw new DomainException('Global rule number conflict: '.implode(', ', $conflicts));
        }
    }
}
