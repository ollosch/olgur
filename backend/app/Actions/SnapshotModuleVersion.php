<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Services\Content\ContentAdapterRegistry;
use App\Services\Content\ContentEntityAdapter;
use App\Services\Content\TreeContentAdapter;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\LazyCollection;
use Illuminate\Support\Str;

/**
 * Snapshots a module's current draft content (rules, index entries and game
 * data) into the version tables for a given module version.
 */
final readonly class SnapshotModuleVersion
{
    private const int INSERT_CHUNK_SIZE = 500;

    private const int PARENT_UPDATE_CHUNK_SIZE = 500;

    public function __construct(private ContentAdapterRegistry $adapters) {}

    public function snapshot(Module $module, ModuleVersion $version): void
    {
        foreach (ContentEntityType::cases() as $entityType) {
            $adapter = $this->adapters->for($entityType);

            if ($adapter instanceof TreeContentAdapter) {
                $this->snapshotTree($module, $version, $adapter);
            } else {
                $this->insertSnapshots($module, $version, $adapter, null);
            }
        }
    }

    /**
     * Shared tree snapshot pass for Rules and Index entries: one draft-id to
     * snapshot-id map pass, chunked version inserts, then chunked parent remaps.
     */
    private function snapshotTree(Module $module, ModuleVersion $version, TreeContentAdapter $adapter): void
    {
        /** @var array<string, string> $snapshotIds */
        $snapshotIds = [];

        /** @var array<string, string> $parentDraftIds */
        $parentDraftIds = [];

        $adapter->draftRecords($module)->each(function (Model $record) use (&$snapshotIds, &$parentDraftIds, $adapter): void {
            $draftId = $this->recordKey($record);
            $snapshotIds[$draftId] = $this->newSnapshotId();
            $parentId = $adapter->parentId($record);

            if ($parentId !== null) {
                $parentDraftIds[$draftId] = $parentId;
            }
        });

        $this->insertSnapshots($module, $version, $adapter, $snapshotIds);

        /** @var array<string, string> $parentMap */
        $parentMap = [];

        foreach ($parentDraftIds as $draftId => $parentDraftId) {
            if (isset($snapshotIds[$parentDraftId])) {
                $parentMap[$snapshotIds[$draftId]] = $snapshotIds[$parentDraftId];
            }
        }

        $this->remapParents($adapter, $parentMap);
    }

    /**
     * @param  array<string, string>|null  $snapshotIds
     */
    private function insertSnapshots(
        Module $module,
        ModuleVersion $version,
        ContentEntityAdapter $adapter,
        ?array $snapshotIds,
    ): void {
        $versionModelClass = $adapter->entityType()->versionModelClass();

        $adapter->draftRecords($module)
            ->map(function (Model $record) use ($adapter, $version, $snapshotIds): array {
                $snapshotId = $snapshotIds === null
                    ? $this->newSnapshotId()
                    : $snapshotIds[$this->recordKey($record)];

                return $adapter->versionPayload($record, $version, $snapshotId);
            })
            ->chunk(self::INSERT_CHUNK_SIZE)
            ->each(fn (LazyCollection $chunk) => $versionModelClass::query()->insert($chunk->values()->all()));
    }

    /**
     * @param  array<string, string>  $parentMap  Map of version_id => parent_version_id
     */
    private function remapParents(TreeContentAdapter $adapter, array $parentMap): void
    {
        if ($parentMap === []) {
            return;
        }

        $versionModelClass = $adapter->entityType()->versionModelClass();
        $table = (new $versionModelClass())->getTable();

        foreach (array_chunk($parentMap, self::PARENT_UPDATE_CHUNK_SIZE, true) as $chunk) {
            $ids = array_keys($chunk);
            $bindings = [];

            foreach ($chunk as $id => $parentId) {
                $bindings[] = $id;
                $bindings[] = $parentId;
            }

            DB::update(
                sprintf(
                    'UPDATE `%s` SET `parent_id` = CASE `id` %s END WHERE `id` IN (%s)',
                    $table,
                    implode(' ', array_fill(0, count($chunk), 'WHEN ? THEN ?')),
                    implode(', ', array_fill(0, count($chunk), '?')),
                ),
                [...$bindings, ...$ids],
            );
        }
    }

    private function newSnapshotId(): string
    {
        return Str::lower((string) Str::ulid());
    }

    private function recordKey(Model $record): string
    {
        $key = $record->getKey();
        assert(is_string($key));

        return $key;
    }
}
