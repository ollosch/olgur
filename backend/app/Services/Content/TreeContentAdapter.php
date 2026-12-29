<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Models\Module;
use Illuminate\Database\Eloquent\Model;

/**
 * Tree operations for hierarchical content kinds (Rule and Index entry).
 */
interface TreeContentAdapter extends ContentEntityAdapter
{
    /**
     * @return iterable<int, Model>
     */
    public function children(Model $node): iterable;

    public function parentId(Model $node): ?string;

    public function setParent(Model $node, ?string $parentId): void;

    /**
     * Check whether the node's direct children can move to the node's parent
     * without colliding with existing siblings.
     */
    public function assertChildrenCanBeReParented(Module $module, Model $node): void;

    /**
     * Release any unique values the node occupies in its current parent slot
     * so its children can move into that slot before the node is deleted.
     */
    public function vacateForReParent(Model $node): void;
}
