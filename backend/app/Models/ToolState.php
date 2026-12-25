<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\ToolStateFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $user_id
 * @property string $module_id
 * @property string $tool
 * @property string $name
 * @property array<mixed> $content
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['user_id', 'module_id', 'tool', 'name', 'content'])]
#[Table(name: 'tool_states')]
final class ToolState extends Model
{
    /** @use HasFactory<ToolStateFactory> */
    use HasFactory;

    use HasUlids;

    public const string TOOL_FORMATION_MANAGER = 'formation-manager';

    public const string DEFAULT_FORMATION_MANAGER_NAME = 'Formation Manager';

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'content' => 'array',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<Module, $this>
     */
    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class);
    }
}
