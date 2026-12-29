<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\ModuleVersionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $module_id
 * @property string|null $released_by
 * @property string $version_string
 * @property string $notes
 * @property int $revision
 * @property Carbon|null $released_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['module_id', 'version_string', 'notes', 'revision', 'released_at', 'released_by'])]
final class ModuleVersion extends Model
{
    /** @use HasFactory<ModuleVersionFactory> */
    use HasFactory;

    use HasUlids;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'released_at' => 'datetime',
            'revision' => 'integer',
        ];
    }

    /**
     * Order versions latest release first with deterministic tie-breakers.
     *
     * @param  Builder<ModuleVersion>  $query
     * @return Builder<ModuleVersion>
     */
    protected function scopeOrderedByLatestRelease(Builder $query): Builder
    {
        foreach (self::latestReleaseOrderColumns() as $column) {
            $query->orderByDesc($column);
        }

        return $query;
    }

    /**
     * Columns defining the deterministic latest-release ordering, all
     * descending.
     *
     * @return array<int, string>
     */
    public static function latestReleaseOrderColumns(): array
    {
        return ['released_at', 'created_at', 'id'];
    }

    /**
     * Comparator matching the SQL latest-release ordering for eager-loaded
     * version collections.
     */
    public static function compareLatestRelease(self $left, self $right): int
    {
        $leftValues = [
            'released_at' => $left->released_at?->getTimestamp() ?? 0,
            'created_at' => $left->created_at?->getTimestamp() ?? 0,
            'id' => $left->id,
        ];
        $rightValues = [
            'released_at' => $right->released_at?->getTimestamp() ?? 0,
            'created_at' => $right->created_at?->getTimestamp() ?? 0,
            'id' => $right->id,
        ];

        foreach (self::latestReleaseOrderColumns() as $column) {
            $comparison = $rightValues[$column] <=> $leftValues[$column];

            if ($comparison !== 0) {
                return $comparison;
            }
        }

        return 0;
    }

    /**
     * @return BelongsTo<Module, $this>
     */
    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class);
    }

    /**
     * @return HasMany<GameDatumVersion, $this>
     */
    public function gameDatumVersions(): HasMany
    {
        return $this->hasMany(GameDatumVersion::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function releasedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'released_by');
    }

    /**
     * @return HasMany<RuleVersion, $this>
     */
    public function ruleVersions(): HasMany
    {
        return $this->hasMany(RuleVersion::class);
    }

    /**
     * @return HasMany<IndexEntryVersion, $this>
     */
    public function indexEntryVersions(): HasMany
    {
        return $this->hasMany(IndexEntryVersion::class);
    }

    /**
     * @return HasMany<ModuleVersionReleaseNote, $this>
     */
    public function releaseNotes(): HasMany
    {
        return $this->hasMany(ModuleVersionReleaseNote::class);
    }
}
