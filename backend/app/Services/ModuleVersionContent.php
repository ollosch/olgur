<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ContentEntityType;
use App\Models\ModuleVersion;
use App\Services\Content\ContentAdapterRegistry;

/**
 * Reads a released version's snapshot tables into the flat array shape the
 * frontend consumes. The payload contains no user-specific data, so it can be
 * cached and shared across authorized readers. Kind adapters and the content
 * entity descriptor define the released payload shapes.
 */
final readonly class ModuleVersionContent
{
    public function __construct(private ContentAdapterRegistry $adapters) {}

    /**
     * @return array<int, array<string, mixed>>
     */
    public function rules(ModuleVersion $version): array
    {
        return $this->adapters->for(ContentEntityType::Rule)->releasedContent($version);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function index(ModuleVersion $version): array
    {
        return $this->adapters->for(ContentEntityType::IndexEntry)->releasedContent($version);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function gameData(ModuleVersion $version): array
    {
        return $this->adapters->for(ContentEntityType::GameDatum)->releasedContent($version);
    }
}
