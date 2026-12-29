<?php

declare(strict_types=1);

namespace App\Services\Content;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\ModuleVersion;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\LazyCollection;

/**
 * Internal adapter for one content kind's draft and version operations.
 *
 * The descriptor (`ContentEntityType`) owns kind metadata and field lists; an
 * adapter owns the kind-specific behaviour consumed by the mutation, snapshot,
 * back-edit, and released-read seams.
 */
interface ContentEntityAdapter
{
    public function entityType(): ContentEntityType;

    /**
     * @return array<string, mixed>
     */
    public function draftSnapshot(Model $entity): array;

    /**
     * @return LazyCollection<int, Model>
     */
    public function draftRecords(Module $module): LazyCollection;

    /**
     * @return array<string, mixed>
     */
    public function versionPayload(Model $entity, ModuleVersion $version, string $snapshotId): array;

    /**
     * @return array<int, array<string, mixed>>
     */
    public function releasedContent(ModuleVersion $version): array;

    /**
     * Re-check kind-specific invariants after the Module row lock is taken and
     * before the draft write is applied.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function assertDraftWriteAllowed(Module $module, ?Model $entity, array $attributes): void;

    /**
     * @param  array<string, mixed>  $fields
     */
    public function applyBackEdit(ModuleVersion $version, string $entityId, array $fields): void;

    public function deleteDraft(Model $entity): void;
}
