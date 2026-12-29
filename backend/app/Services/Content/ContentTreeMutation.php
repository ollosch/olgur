<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\DraftChangeClassification;
use App\Enums\TreeDeletionMode;
use App\Models\Module;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * Shared tree deletion and re-parenting algorithm for Rule and Index entry
 * trees, driven by a kind adapter.
 */
final readonly class ContentTreeMutation
{
    public function __construct(private DraftChangeRecorder $recorder) {}

    public function delete(
        Module $module,
        TreeContentAdapter $adapter,
        Model $node,
        TreeDeletionMode $mode,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        if ($mode === TreeDeletionMode::Recursive) {
            $this->deleteSubtree($module, $adapter, $node, $user, $classification);

            return;
        }

        $adapter->assertChildrenCanBeReParented($module, $node);
        $nodeBefore = $adapter->draftSnapshot($node);
        $adapter->vacateForReParent($node);
        $this->reParentChildren($module, $adapter, $node, $user, $classification);
        $this->deleteNode($module, $adapter, $node, $user, $classification, $nodeBefore);
    }

    private function reParentChildren(
        Module $module,
        TreeContentAdapter $adapter,
        Model $node,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        $targetParentId = $adapter->parentId($node);

        foreach ($adapter->children($node) as $child) {
            $before = $adapter->draftSnapshot($child);

            $adapter->setParent($child, $targetParentId);

            $this->recorder->record(
                $module,
                $user,
                $adapter->entityType(),
                $this->entityId($child),
                'update',
                $classification,
                $before,
                $adapter->draftSnapshot($child),
            );
        }
    }

    private function deleteSubtree(
        Module $module,
        TreeContentAdapter $adapter,
        Model $node,
        User $user,
        DraftChangeClassification $classification,
    ): void {
        foreach ($adapter->children($node) as $child) {
            $this->deleteSubtree($module, $adapter, $child, $user, $classification);
        }

        $this->deleteNode($module, $adapter, $node, $user, $classification);
    }

    /**
     * @param  array<string, mixed>|null  $before
     */
    private function deleteNode(
        Module $module,
        TreeContentAdapter $adapter,
        Model $node,
        User $user,
        DraftChangeClassification $classification,
        ?array $before = null,
    ): void {
        $before ??= $adapter->draftSnapshot($node);

        $adapter->deleteDraft($node);

        $this->recorder->record(
            $module,
            $user,
            $adapter->entityType(),
            $this->entityId($node),
            'delete',
            $classification,
            $before,
            null,
        );
    }

    private function entityId(Model $node): string
    {
        $key = $node->getKey();
        assert(is_string($key));

        return $key;
    }
}
