<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\ContentEntityType;
use App\Models\Module;
use App\Models\System;
use App\Services\ProofreadTargets;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Shared validation for the polymorphic proofread target ({entity_type, entity_id}).
 */
trait ResolvesProofreadEntity
{
    /**
     * Resolve the proofread target entity's module, or null when the payload
     * does not identify an existing content entity. Released targets resolve
     * from the latest Released snapshot; the Draft model is only a fallback so
     * unauthorized Draft-only callers keep receiving 403 before validation.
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

        $system = $this->route('system');

        if ($system instanceof System) {
            $module = resolve(ProofreadTargets::class)->validTargetModule($system, $entityType, $entityId);

            if ($module instanceof Module) {
                return $module;
            }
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
     * Post-validation checks that the target is a valid Released target in the system.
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

                $module = resolve(ProofreadTargets::class)->validTargetModule(
                    $system,
                    $this->resolvedEntityType(),
                    $this->string('entity_id')->toString(),
                );

                if (! $module instanceof Module) {
                    $validator->errors()->add('entity_id', 'The selected entity is not a valid proofread target.');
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
