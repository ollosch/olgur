<?php

declare(strict_types=1);

namespace App\Enums;

use App\Models\GameDatum;
use App\Models\GameDatumVersion;
use App\Models\IndexEntry;
use App\Models\IndexEntryVersion;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\RuleVersion;
use Illuminate\Database\Eloquent\Model;

/**
 * The single registry for Draft/Released content kinds.
 *
 * It owns kind strings, model resolution, snapshot fields, back-edit fields,
 * and released-content payload/read metadata.
 */
enum ContentEntityType: string
{
    case Rule = 'rule';
    case IndexEntry = 'index_entry';
    case GameDatum = 'game_datum';

    /**
     * @return class-string<Rule|IndexEntry|GameDatum>
     */
    public function modelClass(): string
    {
        return match ($this) {
            self::Rule => Rule::class,
            self::IndexEntry => IndexEntry::class,
            self::GameDatum => GameDatum::class,
        };
    }

    /**
     * @return class-string<RuleVersion|IndexEntryVersion|GameDatumVersion>
     */
    public function versionModelClass(): string
    {
        return match ($this) {
            self::Rule => RuleVersion::class,
            self::IndexEntry => IndexEntryVersion::class,
            self::GameDatum => GameDatumVersion::class,
        };
    }

    public function isTree(): bool
    {
        return match ($this) {
            self::Rule, self::IndexEntry => true,
            self::GameDatum => false,
        };
    }

    public function resolve(string $id): Rule|IndexEntry|GameDatum|null
    {
        $modelClass = $this->modelClass();

        return $modelClass::query()->find($id);
    }

    /**
     * The Draft change snapshot fields for the entity kind.
     *
     * @return array<string, mixed>
     */
    public function draftSnapshot(Model $entity): array
    {
        return match ($this) {
            self::Rule => $this->ruleDraftSnapshot($entity),
            self::IndexEntry => $this->indexEntryDraftSnapshot($entity),
            self::GameDatum => $this->gameDatumDraftSnapshot($entity),
        };
    }

    /**
     * Editable released-snapshot fields keyed by field name with their type.
     *
     * @return array<string, 'string'|'array'>
     */
    public function backEditFields(): array
    {
        return match ($this) {
            self::Rule => ['content' => 'string'],
            self::IndexEntry => ['definition' => 'string', 'notes' => 'string'],
            self::GameDatum => ['content' => 'array'],
        };
    }

    /**
     * Released snapshot payload for the entity kind, in reader order.
     *
     * @return array<int, array<string, mixed>>
     */
    public function releasedContent(ModuleVersion $version): array
    {
        return match ($this) {
            self::Rule => $this->releasedRules($version),
            self::IndexEntry => $this->releasedIndexEntries($version),
            self::GameDatum => $this->releasedGameData($version),
        };
    }

    public function label(): string
    {
        return match ($this) {
            self::Rule => 'Rule',
            self::IndexEntry => 'Index entry',
            self::GameDatum => 'Game data',
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function ruleDraftSnapshot(Model $entity): array
    {
        assert($entity instanceof Rule);

        return [
            'number' => $entity->number,
            'title' => $entity->title,
            'content' => $entity->content,
            'parent_id' => $entity->parent_id,
            'sort_order' => $entity->sort_order,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function indexEntryDraftSnapshot(Model $entity): array
    {
        assert($entity instanceof IndexEntry);

        return [
            'term' => $entity->term,
            'definition' => $entity->definition,
            'notes' => $entity->notes,
            'relations' => $entity->relations,
            'parent_id' => $entity->parent_id,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function gameDatumDraftSnapshot(Model $entity): array
    {
        assert($entity instanceof GameDatum);

        return [
            'type' => $entity->type->value,
            'slug' => $entity->slug,
            'name' => $entity->name,
            'content' => $entity->content,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function releasedRules(ModuleVersion $version): array
    {
        return RuleVersion::query()
            ->where('module_version_id', $version->id)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (RuleVersion $rule): array => [
                'id' => $rule->id,
                'rule_id' => $rule->rule_id,
                'module_id' => $version->module_id,
                'module_version_id' => $rule->module_version_id,
                'parent_id' => $rule->parent_id,
                'number' => $rule->number,
                'title' => $rule->title,
                'content' => $rule->content,
                'sort_order' => $rule->sort_order,
            ])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function releasedIndexEntries(ModuleVersion $version): array
    {
        return IndexEntryVersion::query()
            ->where('module_version_id', $version->id)
            ->orderBy('term')
            ->orderBy('id')
            ->get()
            ->map(fn (IndexEntryVersion $entry): array => [
                'id' => $entry->id,
                'index_entry_id' => $entry->index_entry_id,
                'module_id' => $version->module_id,
                'module_version_id' => $entry->module_version_id,
                'parent_id' => $entry->parent_id,
                'term' => $entry->term,
                'definition' => $entry->definition,
                'notes' => $entry->notes,
                'relations' => $entry->relations,
            ])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function releasedGameData(ModuleVersion $version): array
    {
        return GameDatumVersion::query()
            ->where('module_version_id', $version->id)
            ->orderBy('type')
            ->orderBy('slug')
            ->orderBy('id')
            ->get()
            ->map(fn (GameDatumVersion $gameDatum): array => [
                'id' => $gameDatum->id,
                'game_datum_id' => $gameDatum->game_datum_id,
                'module_id' => $version->module_id,
                'module_version_id' => $gameDatum->module_version_id,
                'type' => $gameDatum->type->value,
                'name' => $gameDatum->name,
                'slug' => $gameDatum->slug,
                'content' => $gameDatum->content,
            ])
            ->all();
    }
}
