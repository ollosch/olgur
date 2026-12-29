<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\ModuleVersion;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\LazyCollection;

final readonly class GameDatumAdapter extends AbstractContentEntityAdapter
{
    public function entityType(): ContentEntityType
    {
        return ContentEntityType::GameDatum;
    }

    public function draftRecords(Module $module): LazyCollection
    {
        /** @var LazyCollection<int, Model> $records */
        $records = $module->gameData()->cursor();

        return $records;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function assertDraftWriteAllowed(Module $module, ?Model $entity, array $attributes): void
    {
        // Game data has no cross-row draft invariant beyond request validation yet.
    }

    /**
     * @return array<string, mixed>
     */
    public function versionPayload(Model $entity, ModuleVersion $version, string $snapshotId): array
    {
        assert($entity instanceof GameDatum);

        return [
            'id' => $snapshotId,
            'game_datum_id' => $entity->id,
            'module_version_id' => $version->id,
            'type' => $entity->type->value,
            'slug' => $entity->slug,
            'name' => $entity->name,
            'content' => json_encode($entity->content),
        ];
    }
}
