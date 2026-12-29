<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\System;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * A redacted, read-only system view for the Presentation surface. It omits
 * permissions, the full system config, membership data, drafts, and content so
 * non-members cannot infer capabilities or read game content.
 *
 * @mixin System
 */
final class SystemPresentationResource extends JsonResource
{
    public function __construct(System $resource, private readonly bool $isMember)
    {
        parent::__construct($resource);
    }

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Collection<int, Module> $modules */
        $modules = $this->modules;

        if (! $this->isMember) {
            $modules = $modules
                ->filter(fn (Module $module): bool => $module->latestReleasedVersion() instanceof ModuleVersion)
                ->values();
        }

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'description' => $this->description,
            'cover_image' => $this->config?->coverImage,
            'modules' => $modules
                ->map(fn (Module $module): array => (new PresentationModuleResource($module))->resolve($request))
                ->all(),
        ];
    }
}
