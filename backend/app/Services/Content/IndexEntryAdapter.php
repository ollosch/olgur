<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Models\IndexEntry;
use App\Models\Module;
use App\Models\ModuleVersion;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\LazyCollection;
use Illuminate\Validation\ValidationException;

final readonly class IndexEntryAdapter extends AbstractContentEntityAdapter implements TreeContentAdapter
{
    public function entityType(): ContentEntityType
    {
        return ContentEntityType::IndexEntry;
    }

    public function draftRecords(Module $module): LazyCollection
    {
        /** @var LazyCollection<int, Model> $records */
        $records = $module->indexEntries()->cursor();

        return $records;
    }

    /**
     * @return array<string, mixed>
     */
    public function versionPayload(Model $entity, ModuleVersion $version, string $snapshotId): array
    {
        assert($entity instanceof IndexEntry);

        return [
            'id' => $snapshotId,
            'index_entry_id' => $entity->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'term' => $entity->term,
            'definition' => $entity->definition,
            'notes' => $entity->notes,
            'relations' => json_encode($entity->relations),
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function assertDraftWriteAllowed(Module $module, ?Model $entity, array $attributes): void
    {
        // Index entries have no cross-row draft invariant beyond request validation.
    }

    /**
     * @return iterable<int, Model>
     */
    public function children(Model $node): iterable
    {
        assert($node instanceof IndexEntry);

        return $node->children()->get();
    }

    public function parentId(Model $node): ?string
    {
        assert($node instanceof IndexEntry);

        return $node->parent_id;
    }

    public function setParent(Model $node, ?string $parentId): void
    {
        assert($node instanceof IndexEntry);

        $node->update(['parent_id' => $parentId]);
    }

    public function assertChildrenCanBeReParented(Module $module, Model $node): void
    {
        assert($node instanceof IndexEntry);

        $children = $node->children()->get();

        if ($children->isEmpty()) {
            return;
        }

        foreach ($children as $child) {
            $query = IndexEntry::query()
                ->where('module_id', $module->id)
                ->where('term', $child->term)
                ->whereKeyNot($child->id);

            if ($node->parent_id === null) {
                $query->whereNull('parent_id');
            } else {
                $query->where('parent_id', $node->parent_id);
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
}
