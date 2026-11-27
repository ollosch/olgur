<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Module;
use App\Models\ModuleVersion;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Redacted module entry for the Presentation surface: metadata and release
 * status only. It exposes no permissions, full config, draft revision, or
 * content.
 *
 * @mixin Module
 */
final class PresentationModuleResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $latest = $this->latestReleasedVersion();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'description' => $this->description,
            'cover_image' => $this->config->coverImage(),
            'is_core' => $this->is_core,
            'sort_order' => $this->sort_order,
            'released' => $latest instanceof ModuleVersion,
            'latest_released_version' => $latest?->version_string,
            'released_at' => $latest?->released_at?->toIso8601String(),
        ];
    }
}
