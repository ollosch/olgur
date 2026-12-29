<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Enums\GameDataType;
use App\Models\GameDatum;
use App\Models\Module;
use App\Models\ModuleVersion;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\LazyCollection;
use Illuminate\Validation\ValidationException;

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
        /** @var string $type */
        $type = $attributes['type'];

        $message = match ($type) {
            GameDataType::Sop->value => 'This module already has a sequence of play.',
            GameDataType::Formation->value => 'This module already has a formation roster.',
            default => null,
        };

        if ($message === null) {
            return;
        }

        $query = $module->gameData()->where('type', $type);

        if ($entity instanceof GameDatum) {
            $query->whereKeyNot($entity->id);
        }

        if ($query->exists()) {
            throw ValidationException::withMessages(['type' => $message]);
        }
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
