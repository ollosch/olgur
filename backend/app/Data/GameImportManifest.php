<?php

declare(strict_types=1);

namespace App\Data;

final readonly class GameImportManifest
{
    /**
     * @param  list<GameImportModule>  $modules
     */
    public function __construct(
        public string $gameDir,
        public string $systemSlug,
        public string $systemName,
        public bool $globalRuleNumbers,
        public int $tocDepth,
        public array $modules,
        public bool $synthesizeCore,
        public ?string $manifestCoreSlug,
    ) {}
}
