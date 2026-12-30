<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\Proofread;
use App\Models\System;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Shared validation for the polymorphic proofread target ({entity_type, entity_id}).
 */
trait ResolvesProofreadEntity
{
    /**
     * Resolve the proofread target entity's module, or null when the payload
     * does not identify an existing content entity.
     */
    protected function proofreadTargetModule(): ?Module
    {
        $entityTypeValue = $this->input('entity_type');
        $entityId = $this->input('entity_id');

        if (! is_string($entityTypeValue) || ! is_string($entityId)) {
            return null;
        }

        $entityType = ContentEntityType::tryFrom($entityTypeValue);

        if (! $entityType instanceof ContentEntityType) {
            return null;
        }

        $entity = $entityType->resolve($entityId);

        if ($entity === null) {
            return null;
        }

        $module = $entity->module()->first();

        return $module instanceof Module ? $module : null;
    }

    /**
     * Validation rules for the proofread target.
     *
     * @return array<string, mixed>
     */
    public function proofreadEntityRules(): array
    {
        return [
            'entity_type' => ['required', Rule::enum(ContentEntityType::class)],
            'entity_id' => ['required', 'string', 'ulid'],
        ];
    }

    /**
     * Post-validation checks that the target resolves to an entity in the system.
     *
     * @return array<int, callable>
     */
    public function proofreadEntityAfter(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                /** @var System $system */
                $system = $this->route('system');

                $entity = Proofread::resolveEntity(
                    $this->resolvedEntityType(),
                    $this->string('entity_id')->toString(),
                );

                if ($entity === null) {
                    $validator->errors()->add('entity_id', 'The selected entity does not exist.');

                    return;
                }

                $module = $entity->module()->first();

                if ($module === null || $module->system_id !== $system->id) {
                    $validator->errors()->add('entity_id', 'The selected entity does not belong to this system.');
                }
            },
        ];
    }

    /**
     * Resolve the validated proofread target entity type descriptor.
     */
    public function resolvedEntityType(): ContentEntityType
    {
        return ContentEntityType::from($this->string('entity_type')->toString());
    }
}
