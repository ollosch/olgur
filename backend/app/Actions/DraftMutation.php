<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\DraftChangeClassification;
use App\Enums\TreeDeletionMode;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\User;
use App\Services\RuleNumberIntegrity;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Owns every Draft content mutation for Rules, Index entries, and Game data:
 * the transaction, before/after snapshots, classification, revision bump, and
 * Draft change record.
 */
final readonly class DraftMutation
{
    public function __construct(private RuleNumberIntegrity $ruleNumberIntegrity) {}

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createRule(
        Module $module,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): Rule {
        return DB::transaction(function () use ($module, $attributes, $user, $classification): Rule {
            $this->assertRuleNumberIsAvailable($module, $attributes);

            $rule = $module->rules()->create($attributes);

            $this->recordChange(
                $module,
                $user,
                'rule',
                $rule->id,
                'create',
                $classification,
                null,
                $this->snapshotRule($rule),
            );

            return $rule;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateRule(
        Module $module,
        Rule $rule,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): Rule {
        return DB::transaction(function () use ($module, $rule, $attributes, $user, $classification): Rule {
            $this->assertRuleNumberIsAvailable($module, $attributes, $rule);

            $before = $this->snapshotRule($rule);

            $rule->update($attributes);

            $this->recordChange(
                $module,
                $user,
                'rule',
                $rule->id,
                'update',
                $classification,
                $before,
                $this->snapshotRule($rule),
            );

            return $rule;
        });
    }

    public function deleteRule(
        Module $module,
        Rule $rule,
        TreeDeletionMode $mode,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        DB::transaction(function () use ($module, $rule, $mode, $user, $classification): void {
            if ($mode === TreeDeletionMode::Recursive) {
                $this->deleteRuleSubtree($module, $rule, $user, $classification);

                return;
            }

            $this->reParentRuleChildren($module, $rule, $user, $classification);

            $this->deleteRuleNode($module, $rule, $user, $classification);
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createIndexEntry(
        Module $module,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): IndexEntry {
        return DB::transaction(function () use ($module, $attributes, $user, $classification): IndexEntry {
            $indexEntry = $module->indexEntries()->create($attributes);

            $this->recordChange(
                $module,
                $user,
                'index_entry',
                $indexEntry->id,
                'create',
                $classification,
                null,
                $this->snapshotIndexEntry($indexEntry),
            );

            return $indexEntry;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateIndexEntry(
        Module $module,
        IndexEntry $indexEntry,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): IndexEntry {
        return DB::transaction(function () use ($module, $indexEntry, $attributes, $user, $classification): IndexEntry {
            $before = $this->snapshotIndexEntry($indexEntry);

            $indexEntry->update($attributes);

            $this->recordChange(
                $module,
                $user,
                'index_entry',
                $indexEntry->id,
                'update',
                $classification,
                $before,
                $this->snapshotIndexEntry($indexEntry),
            );

            return $indexEntry;
        });
    }

    public function deleteIndexEntry(
        Module $module,
        IndexEntry $indexEntry,
        TreeDeletionMode $mode,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        DB::transaction(function () use ($module, $indexEntry, $mode, $user, $classification): void {
            if ($mode === TreeDeletionMode::Recursive) {
                $this->deleteIndexEntrySubtree($module, $indexEntry, $user, $classification);

                return;
            }

            $this->assertIndexEntriesCanBeReParented($module, $indexEntry);
            $this->reParentIndexEntryChildren($module, $indexEntry, $user, $classification);

            $this->deleteIndexEntryNode($module, $indexEntry, $user, $classification);
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function createGameDatum(
        Module $module,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): GameDatum {
        return DB::transaction(function () use ($module, $attributes, $user, $classification): GameDatum {
            $gameDatum = $module->gameData()->create($attributes);

            $this->recordChange(
                $module,
                $user,
                'game_datum',
                $gameDatum->id,
                'create',
                $classification,
                null,
                $this->snapshotGameDatum($gameDatum),
            );

            return $gameDatum;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function updateGameDatum(
        Module $module,
        GameDatum $gameDatum,
        array $attributes,
        User $user,
        DraftChangeClassification $classification,
    ): GameDatum {
        return DB::transaction(function () use ($module, $gameDatum, $attributes, $user, $classification): GameDatum {
            $before = $this->snapshotGameDatum($gameDatum);

            $gameDatum->update($attributes);

            $this->recordChange(
                $module,
                $user,
                'game_datum',
                $gameDatum->id,
                'update',
                $classification,
                $before,
                $this->snapshotGameDatum($gameDatum),
            );

            return $gameDatum;
        });
    }

    public function deleteGameDatum(
        Module $module,
        GameDatum $gameDatum,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        DB::transaction(function () use ($module, $gameDatum, $user, $classification): void {
            $before = $this->snapshotGameDatum($gameDatum);

            $gameDatum->delete();

            $this->recordChange(
                $module,
                $user,
                'game_datum',
                $gameDatum->id,
                'delete',
                $classification,
                $before,
                null,
            );
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function assertRuleNumberIsAvailable(Module $module, array $attributes, ?Rule $ignore = null): void
    {
        /** @var string $number */
        $number = $attributes['number'];

        $system = $this->ruleNumberIntegrity->lockSystem($module->system()->firstOrFail());

        if ($this->ruleNumberIntegrity->hasCrossModuleDuplicate($system, $module, $number, $ignore)) {
            throw ValidationException::withMessages([
                'number' => 'This rule number already exists in another module of this system.',
            ]);
        }
    }

    private function reParentRuleChildren(
        Module $module,
        Rule $rule,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        foreach ($rule->children()->get() as $child) {
            $before = $this->snapshotRule($child);

            $child->update(['parent_id' => $rule->parent_id]);

            $this->recordChange(
                $module,
                $user,
                'rule',
                $child->id,
                'update',
                $classification,
                $before,
                $this->snapshotRule($child),
            );
        }
    }

    private function deleteRuleSubtree(
        Module $module,
        Rule $rule,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        foreach ($rule->children()->get() as $child) {
            $this->deleteRuleSubtree($module, $child, $user, $classification);
        }

        $this->deleteRuleNode($module, $rule, $user, $classification);
    }

    private function deleteRuleNode(
        Module $module,
        Rule $rule,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        $before = $this->snapshotRule($rule);

        $rule->delete();

        $this->recordChange(
            $module,
            $user,
            'rule',
            $rule->id,
            'delete',
            $classification,
            $before,
            null,
        );
    }

    private function assertIndexEntriesCanBeReParented(Module $module, IndexEntry $indexEntry): void
    {
        $children = $indexEntry->children()->get();

        if ($children->isEmpty()) {
            return;
        }

        foreach ($children as $child) {
            $query = IndexEntry::query()
                ->where('module_id', $module->id)
                ->where('term', $child->term)
                ->whereKeyNot($child->id);

            if ($indexEntry->parent_id === null) {
                $query->whereNull('parent_id');
            } else {
                $query->where('parent_id', $indexEntry->parent_id);
            }

            if ($query->exists()) {
                throw ValidationException::withMessages([
                    'parent_id' => sprintf(
                        'Cannot re-parent index entry "%s": an index entry with the same term already exists under the target parent.',
                        $child->term,
                    ),
                ]);
            }
        }
    }

    private function reParentIndexEntryChildren(
        Module $module,
        IndexEntry $indexEntry,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        foreach ($indexEntry->children()->get() as $child) {
            $before = $this->snapshotIndexEntry($child);

            $child->update(['parent_id' => $indexEntry->parent_id]);

            $this->recordChange(
                $module,
                $user,
                'index_entry',
                $child->id,
                'update',
                $classification,
                $before,
                $this->snapshotIndexEntry($child),
            );
        }
    }

    private function deleteIndexEntrySubtree(
        Module $module,
        IndexEntry $indexEntry,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        foreach ($indexEntry->children()->get() as $child) {
            $this->deleteIndexEntrySubtree($module, $child, $user, $classification);
        }

        $this->deleteIndexEntryNode($module, $indexEntry, $user, $classification);
    }

    private function deleteIndexEntryNode(
        Module $module,
        IndexEntry $indexEntry,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        $before = $this->snapshotIndexEntry($indexEntry);

        $indexEntry->delete();

        $this->recordChange(
            $module,
            $user,
            'index_entry',
            $indexEntry->id,
            'delete',
            $classification,
            $before,
            null,
        );
    }

    /**
     * @param  'create'|'update'|'delete'  $changeType
     * @param  array<string, mixed>|null  $contentBefore
     * @param  array<string, mixed>|null  $contentAfter
     */
    private function recordChange(
        Module $module,
        User $user,
        string $entityType,
        string $entityId,
        string $changeType,
        DraftChangeClassification $classification,
        ?array $contentBefore,
        ?array $contentAfter,
    ): void {
        $module->draftChanges()->create([
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'change_type' => $changeType,
            'classification' => $classification,
            'content_before' => $contentBefore,
            'content_after' => $contentAfter,
            'changed_by' => $user->id,
            'changed_at' => now(),
        ]);

        $module->increment('draft_revision');
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshotRule(Rule $rule): array
    {
        return [
            'number' => $rule->number,
            'title' => $rule->title,
            'content' => $rule->content,
            'parent_id' => $rule->parent_id,
            'sort_order' => $rule->sort_order,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshotIndexEntry(IndexEntry $indexEntry): array
    {
        return [
            'term' => $indexEntry->term,
            'definition' => $indexEntry->definition,
            'notes' => $indexEntry->notes,
            'relations' => $indexEntry->relations,
            'parent_id' => $indexEntry->parent_id,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshotGameDatum(GameDatum $gameDatum): array
    {
        return [
            'type' => $gameDatum->type->value,
            'slug' => $gameDatum->slug,
            'name' => $gameDatum->name,
            'content' => $gameDatum->content,
        ];
    }
}
