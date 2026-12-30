<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\RuleVersionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\WithoutTimestamps;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $id
 * @property string|null $rule_id
 * @property string $module_version_id
 * @property string|null $parent_id
 * @property string $number
 * @property string $title
 * @property string $content
 * @property int $sort_order
 */
#[Fillable(['rule_id', 'module_version_id', 'parent_id', 'number', 'title', 'content', 'sort_order'])]
#[WithoutTimestamps]
final class RuleVersion extends Model
{
    /** @use HasFactory<RuleVersionFactory> */
    use HasFactory;

    use HasUlids;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
        ];
    }
}
