<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ContentEntityType;
use App\Models\ModuleVersion;

/**
 * Reads a released version's snapshot tables into the flat array shape the
 * frontend consumes. The payload contains no user-specific data, so it can be
 * cached and shared across authorized readers. Kind metadata and payload
 * shapes come from the content entity descriptor.
 */
final class ModuleVersionContent
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public function rules(ModuleVersion $version): array
    {
        return ContentEntityType::Rule->releasedContent($version);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function index(ModuleVersion $version): array
    {
        return ContentEntityType::IndexEntry->releasedContent($version);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function gameData(ModuleVersion $version): array
    {
        return ContentEntityType::GameDatum->releasedContent($version);
    }
}
