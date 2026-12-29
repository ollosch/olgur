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
    public function __construct(private ContentAdapterRegistry $adapters) {}

    public function snapshot(Module $module, ModuleVersion $version): void
    {
        foreach (ContentEntityType::cases() as $entityType) {
            $this->snapshotKind($module, $version, $this->adapters->for($entityType));
        }
    }

    private function snapshotKind(Module $module, ModuleVersion $version, ContentEntityAdapter $adapter): void
    {
        $versionModelClass = $adapter->entityType()->versionModelClass();

        /** @var array<string, string> $map */
        $map = [];

        $adapter->draftRecords($module)->each(function (Model $record) use (&$map): void {
            $map[$this->recordKey($record)] = Str::lower((string) Str::ulid());
        });

        $adapter->draftRecords($module)
            ->map(fn (Model $record): array => $adapter->versionPayload($record, $version, $map[$this->recordKey($record)]))
            ->chunk(500)
            ->each(fn (LazyCollection $chunk) => $versionModelClass::query()->insert($chunk->values()->all()));

        if (! $adapter instanceof TreeContentAdapter) {
            return;
        }

        /** @var array<string, string> $parentMap */
        $parentMap = [];

        $adapter->draftRecords($module)->each(function (Model $record) use (&$map, &$parentMap, $adapter): void {
            $parentId = $adapter->parentId($record);

            if ($parentId !== null && isset($map[$parentId])) {
                $parentMap[$map[$this->recordKey($record)]] = $map[$parentId];
            }
        });

        if ($parentMap !== []) {
            $table = (new $versionModelClass())->getTable();
            $this->bulkUpdateParents($table, $parentMap);
        }
    }

    private function recordKey(Model $record): string
    {
        $key = $record->getKey();
        assert(is_string($key));

        return $key;
    }

    /**
     * @param  array<string, string>  $parentMap  Map of version_id => parent_version_id
     */
    private function bulkUpdateParents(string $table, array $parentMap): void
    {
        $cases = '';
        $ids = [];

        foreach ($parentMap as $id => $parentId) {
            $cases .= sprintf("WHEN '%s' THEN '%s' ", $id, $parentId);
            $ids[] = $id;
        }

        $idList = implode("', '", $ids);

        DB::statement(sprintf("UPDATE `%s` SET `parent_id` = CASE `id` %sEND WHERE `id` IN ('%s')", $table, $cases, $idList));
    }
}
