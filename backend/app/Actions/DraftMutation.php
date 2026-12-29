<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\ContentEntityType;
use App\Enums\DraftChangeClassification;
use App\Enums\TreeDeletionMode;
use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\Rule;
use App\Models\User;
use App\Services\Content\ContentAdapterRegistry;
use App\Services\Content\ContentTreeMutation;
use App\Services\Content\ContentWriteLocks;
use App\Services\Content\DraftChangeRecorder;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Owns every Draft content mutation for Rules, Index entries, and Game data:
 * the transaction, locking, before/after snapshots, classification, revision
 * bump, and Draft change record.
 */
final readonly class DraftMutation
{
    public function __construct(
        private ContentWriteLocks $locks,
        private ContentAdapterRegistry $adapters,
        private DraftChangeRecorder $recorder,
        private ContentTreeMutation $treeMutation,
    ) {}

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
            $module = $this->locks->lockRuleModule($module);
            $adapter = $this->adapters->for(ContentEntityType::Rule);

            $adapter->assertDraftWriteAllowed($module, null, $attributes);

            $rule = $this->writeRule(static fn (): Rule => $module->rules()->create($attributes));

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::Rule,
                $rule->id,
                'create',
                $classification,
                null,
                $adapter->draftSnapshot($rule),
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
            $module = $this->locks->lockRuleModule($module);
            $rule->refresh();
            $adapter = $this->adapters->for(ContentEntityType::Rule);

            $adapter->assertDraftWriteAllowed($module, $rule, $attributes);

            $before = $adapter->draftSnapshot($rule);

            $this->writeRule(static function () use ($rule, $attributes): void {
                $rule->update($attributes);
            });

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::Rule,
                $rule->id,
                'update',
                $classification,
                $before,
                $adapter->draftSnapshot($rule),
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
            $module = $this->locks->lockRuleModule($module);
            $rule->refresh();

            $this->treeMutation->delete(
                $module,
                $this->adapters->tree(ContentEntityType::Rule),
                $rule,
                $mode,
                $user,
                $classification,
            );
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
            $module = $this->locks->lockModule($module);
            $adapter = $this->adapters->for(ContentEntityType::IndexEntry);

            $adapter->assertDraftWriteAllowed($module, null, $attributes);

            $indexEntry = $module->indexEntries()->create($attributes);

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::IndexEntry,
                $indexEntry->id,
                'create',
                $classification,
                null,
                $adapter->draftSnapshot($indexEntry),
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
            $module = $this->locks->lockModule($module);
            $indexEntry->refresh();
            $adapter = $this->adapters->for(ContentEntityType::IndexEntry);

            $adapter->assertDraftWriteAllowed($module, $indexEntry, $attributes);

            $before = $adapter->draftSnapshot($indexEntry);

            $indexEntry->update($attributes);

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::IndexEntry,
                $indexEntry->id,
                'update',
                $classification,
                $before,
                $adapter->draftSnapshot($indexEntry),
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
            $module = $this->locks->lockModule($module);
            $indexEntry->refresh();

            $this->treeMutation->delete(
                $module,
                $this->adapters->tree(ContentEntityType::IndexEntry),
                $indexEntry,
                $mode,
                $user,
                $classification,
            );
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
            $module = $this->locks->lockModule($module);
            $adapter = $this->adapters->for(ContentEntityType::GameDatum);

            $adapter->assertDraftWriteAllowed($module, null, $attributes);

            $gameDatum = $module->gameData()->create($attributes);

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::GameDatum,
                $gameDatum->id,
                'create',
                $classification,
                null,
                $adapter->draftSnapshot($gameDatum),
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
            $module = $this->locks->lockModule($module);
            $gameDatum->refresh();
            $adapter = $this->adapters->for(ContentEntityType::GameDatum);

            $adapter->assertDraftWriteAllowed($module, $gameDatum, $attributes);

            $before = $adapter->draftSnapshot($gameDatum);

            $gameDatum->update($attributes);

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::GameDatum,
                $gameDatum->id,
                'update',
                $classification,
                $before,
                $adapter->draftSnapshot($gameDatum),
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
            $module = $this->locks->lockModule($module);
            $gameDatum->refresh();
            $adapter = $this->adapters->for(ContentEntityType::GameDatum);

            $before = $adapter->draftSnapshot($gameDatum);

            $adapter->deleteDraft($gameDatum);

            $this->recorder->record(
                $module,
                $user,
                ContentEntityType::GameDatum,
                $gameDatum->id,
                'delete',
                $classification,
                $before,
                null,
            );
        });
    }

    /**
     * Translate a Rule `(number, module_id)` unique-index race into the same
     * 422 `number` field error that ordinary validation returns.
     *
     * @template T
     *
     * @param  Closure(): T  $write
     * @return T
     */
    private function writeRule(Closure $write): mixed
    {
        try {
            return $write();
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages([
                'number' => (string) __('validation.unique', ['attribute' => 'number']),
            ]);
        }
    }
}
