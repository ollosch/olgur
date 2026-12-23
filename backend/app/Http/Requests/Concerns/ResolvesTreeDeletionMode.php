<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Enums\TreeDeletionMode;
use Illuminate\Validation\Rule;

trait ResolvesTreeDeletionMode
{
    /**
     * @return array<int, mixed>
     */
    public function deletionModeRules(): array
    {
        return ['sometimes', Rule::enum(TreeDeletionMode::class)];
    }

    public function mode(): TreeDeletionMode
    {
        /** @var string $mode */
        $mode = $this->validated('mode') ?? TreeDeletionMode::ReParent->value;

        return TreeDeletionMode::from($mode);
    }
}
