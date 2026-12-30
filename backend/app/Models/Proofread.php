<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ContentEntityType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $user_id
 * @property string $system_id
 * @property string $entity_type
 * @property string $entity_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['user_id', 'system_id', 'entity_type', 'entity_id'])]
#[Table(name: 'proofreads')]
final class Proofread extends Model
{
    /** @use HasFactory<Factory<Proofread>> */
    use HasFactory;

    use HasUlids;

    /**
     * Resolve the target entity for a proofread through the kind descriptor.
     */
    public static function resolveEntity(ContentEntityType $entityType, string $entityId): Rule|IndexEntry|GameDatum|null
    {
        return $entityType->resolve($entityId);
    }
}
