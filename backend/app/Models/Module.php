<?php

declare(strict_types=1);

namespace App\Models;

use App\Data\ModuleConfig;
use App\Enums\GameDataType;
use Database\Factories\ModuleFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * @property string $id
 * @property string $system_id
 * @property string $slug
 * @property string $name
 * @property string $description
 * @property ModuleConfig $config
 * @property bool $is_core
 * @property int $sort_order
 * @property int $draft_revision
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['system_id', 'slug', 'name', 'description', 'config', 'is_core', 'sort_order'])]
final class Module extends Model
{
    /** @use HasFactory<ModuleFactory> */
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
            'config' => ModuleConfig::class,
            'is_core' => 'boolean',
            'sort_order' => 'integer',
            'draft_revision' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<System, $this>
     */
    public function system(): BelongsTo
    {
        return $this->belongsTo(System::class);
    }

    /**
     * @return HasMany<Subscription, $this>
     */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /**
     * @return HasMany<Rule, $this>
     */
    public function rules(): HasMany
    {
        return $this->hasMany(Rule::class)->orderBy('sort_order');
    }

    /**
     * @return HasMany<IndexEntry, $this>
     */
    public function indexEntries(): HasMany
    {
        return $this->hasMany(IndexEntry::class)->orderBy('term');
    }

    /**
     * @return HasMany<GameDatum, $this>
     */
    public function gameData(): HasMany
    {
        return $this->hasMany(GameDatum::class);
    }

    /**
     * The module's sequence-of-play row, if it defines one.
     *
     * A module has at most one SOP, enforced under the Module-locked Draft
     * mutation seam (with early request validation for ordinary 422s).
     */
    public function sop(): ?GameDatum
    {
        return $this->gameData()
            ->where('type', GameDataType::Sop->value)
            ->first();
    }

    /**
     * The module's formation roster row, if it defines one.
     *
     * A module has at most one formation roster, enforced under the
     * Module-locked Draft mutation seam (with early request validation for
     * ordinary 422s).
     */
    public function formation(): ?GameDatum
    {
        return $this->gameData()
            ->where('type', GameDataType::Formation->value)
            ->first();
    }

    /**
     * @return HasMany<ModuleVersion, $this>
     */
    public function versions(): HasMany
    {
        return $this->hasMany(ModuleVersion::class);
    }

    /**
     * The module's latest released version, bounded to one row per module
     * when eager-loaded. Ordering is deterministic: released_at, then
     * created_at, then id, all descending, matching
     * ModuleVersion::orderedByLatestRelease().
     *
     * @return HasOne<ModuleVersion, $this>
     */
    public function latestReleasedVersionRecord(): HasOne
    {
        return $this->hasOne(ModuleVersion::class)
            ->ofMany(
                ['released_at' => 'max', 'created_at' => 'max', 'id' => 'max'],
                fn (Builder $query): Builder => $query->whereNotNull('released_at'),
            );
    }

    /**
     * The most recently released version, using an eager-loaded relation when
     * available so resources avoid an N+1 query. Ordering is deterministic:
     * released_at, then created_at, then id, all descending.
     */
    public function latestReleasedVersion(): ?ModuleVersion
    {
        if ($this->relationLoaded('latestReleasedVersionRecord')) {
            $latest = $this->getRelation('latestReleasedVersionRecord');

            return $latest instanceof ModuleVersion ? $latest : null;
        }

        if (! $this->relationLoaded('versions')) {
            return $this->latestReleasedVersionRecord()->first();
        }

        /** @var Collection<int, ModuleVersion> $versions */
        $versions = $this->versions;

        return $this->latestReleasedFrom($versions);
    }

    /**
     * @return HasMany<ModuleDraftChange, $this>
     */
    public function draftChanges(): HasMany
    {
        return $this->hasMany(ModuleDraftChange::class);
    }

    /**
     * @return HasMany<ToolState, $this>
     */
    public function toolStates(): HasMany
    {
        return $this->hasMany(ToolState::class);
    }

    public function isSubscriber(User $user): bool
    {
        return $this->subscriptions()->where('user_id', $user->id)->exists();
    }

    public function isEditor(User $user): bool
    {
        return $this->subscriptions()->where('user_id', $user->id)->where('editor', true)->exists();
    }

    /**
     * @param  Collection<int, ModuleVersion>  $versions
     */
    private function latestReleasedFrom(Collection $versions): ?ModuleVersion
    {
        /** @var ModuleVersion|null $latest */
        $latest = $versions
            ->filter(fn (ModuleVersion $version): bool => $version->released_at !== null)
            ->sort(fn (ModuleVersion $left, ModuleVersion $right): int => ModuleVersion::compareLatestRelease($left, $right))
            ->first();

        return $latest;
    }
}
