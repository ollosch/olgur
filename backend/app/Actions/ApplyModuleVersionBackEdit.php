<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Services\Content\ContentAdapterRegistry;
use App\Services\Content\ContentWriteLocks;
use App\Services\ModuleVersionContentCache;
use Illuminate\Support\Facades\DB;

/**
 * Applies a constrained, latest-only back-edit to a single snapshot record.
 *
 * Back-edits may change reader-facing text or content data, but never tree
 * structure, identifiers, or references. They create no amendment history; each
 * success increments the snapshot's opaque `revision` so released-content caches
 * are bypassed without changing the `version_string`.
 */
final readonly class ApplyModuleVersionBackEdit
{
    public function __construct(
        private ContentWriteLocks $locks,
        private ContentAdapterRegistry $adapters,
        private ModuleVersionContentCache $cache,
    ) {}

    /**
     * @param  array<string, mixed>  $content
     */
    public function execute(
        Module $module,
        ModuleVersion $version,
        ContentEntityType $entityType,
        string $entityId,
        int $expectedRevision,
        array $content,
    ): ModuleVersion {
        $updated = DB::transaction(function () use ($module, $version, $entityType, $entityId, $expectedRevision, $content): ModuleVersion {
            $module = $this->locks->lockSystemThenModule($module);

            $version = ModuleVersion::query()
                ->whereKey($version->id)
                ->lockForUpdate()
                ->firstOrFail();

            $latest = ModuleVersion::query()
                ->where('module_id', $module->id)
                ->whereNotNull('released_at')
                ->orderedByLatestRelease()
                ->lockForUpdate()
                ->first();

            abort_if($latest === null || $latest->id !== $version->id, 409, 'Only the latest released version can receive back-edits.');
            abort_if($version->revision !== $expectedRevision, 409, 'The version has changed since it was loaded. Reload and try again.');

            $adapter = $this->adapters->for($entityType);
            $adapter->applyBackEdit($version, $entityId, $this->declaredBackEditFields($entityType, $content));

            $version->increment('revision');

            return $version->refresh();
        });

        $this->cache->forgetRevision($updated->id, $expectedRevision);

        return $updated;
    }

    /**
     * Apply only descriptor-declared fields whose value matches the declared type.
     *
     * @param  array<string, mixed>  $content
     * @return array<string, mixed>
     */
    private function declaredBackEditFields(ContentEntityType $entityType, array $content): array
    {
        /** @var array<string, mixed> $fields */
        $fields = [];

        foreach ($entityType->backEditFields() as $field => $type) {
            if (! array_key_exists($field, $content)) {
                continue;
            }

            $value = $content[$field];

            if (($type === 'string' && is_string($value)) || ($type === 'array' && is_array($value))) {
                $fields[$field] = $value;
            }
        }

        return $fields;
    }
}
