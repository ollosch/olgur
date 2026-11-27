<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A redacted system view for discovery. It deliberately omits permissions and
 * the full system config so non-members cannot infer capabilities.
 *
 * @mixin System
 */
final class DiscoverableSystemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var array<int, Module> $releasedModules */
        $releasedModules = $this->modules
            ->filter(fn (Module $module): bool => $module->versions
                ->contains(fn (ModuleVersion $version): bool => $version->released_at !== null))
            ->values()
            ->all();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'description' => $this->description,
            'cover_image' => $this->config?->coverImage,
            'release_summary' => [
                'released_module_count' => count($releasedModules),
                'released_modules' => array_map(fn (Module $module): array => [
                    'id' => $module->id,
                    'slug' => $module->slug,
                    'name' => $module->name,
                    'is_core' => $module->is_core,
                ], $releasedModules),
            ],
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
