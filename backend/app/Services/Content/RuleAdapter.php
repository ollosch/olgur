<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\System;
use App\Services\RuleNumberIntegrity;
use App\Services\TreeGuard;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\LazyCollection;
use Illuminate\Validation\ValidationException;

final readonly class RuleAdapter extends AbstractContentEntityAdapter implements TreeContentAdapter
{
    public function __construct(
        private RuleNumberIntegrity $ruleNumberIntegrity,
        private TreeGuard $treeGuard,
    ) {}

    public function entityType(): ContentEntityType
    {
        return ContentEntityType::Rule;
    }

    public function draftRecords(Module $module): LazyCollection
    {
        /** @var LazyCollection<int, Model> $records */
        $records = $module->rules()->cursor();

        return $records;
    }

    /**
     * @return array<string, mixed>
     */
    public function versionPayload(Model $entity, ModuleVersion $version, string $snapshotId): array
    {
        assert($entity instanceof Rule);

        return [
            'id' => $snapshotId,
            'rule_id' => $entity->id,
            'module_version_id' => $version->id,
            'parent_id' => null,
            'number' => $entity->number,
            'title' => $entity->title,
            'content' => $entity->content,
            'sort_order' => $entity->sort_order,
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function assertDraftWriteAllowed(Module $module, ?Model $entity, array $attributes): void
    {
        $rule = $entity instanceof Rule ? $entity : null;
        $parentId = array_key_exists('parent_id', $attributes)
            ? $attributes['parent_id']
            : $rule?->parent_id;
        $this->treeGuard->assertValidParent($this->entityType(), $module, $parentId, $rule?->id);

        /** @var string $number */
        $number = $attributes['number'];
        $system = $module->system;
        assert($system instanceof System);

        if ($this->ruleNumberIntegrity->hasCrossModuleDuplicate($system, $module, $number)) {
            throw ValidationException::withMessages([
                'number' => 'This rule number already exists in another module of this system.',
            ]);
        }

        if ($this->ruleNumberIntegrity->hasSameModuleDuplicate($module, $number, $rule)) {
            throw ValidationException::withMessages([
                'number' => (string) __('validation.unique', ['attribute' => 'number']),
            ]);
        }
    }

    /**
     * @return iterable<int, Model>
     */
    public function children(Model $node): iterable
    {
        assert($node instanceof Rule);

        return $node->children()->get();
    }

    public function parentId(Model $node): ?string
    {
        assert($node instanceof Rule);

        return $node->parent_id;
    }

    public function setParent(Model $node, ?string $parentId): void
    {
        assert($node instanceof Rule);

        $node->update(['parent_id' => $parentId]);
    }

    public function assertChildrenCanBeReParented(Module $module, Model $node): void
    {
        // Rule children have no sibling collision constraint on re-parent.
    }

    public function vacateForReParent(Model $node): void
    {
        // Rule rows have no parent-slot uniqueness constraint to release.
    }
}
