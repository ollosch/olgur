<?php

declare(strict_types=1);

namespace App\Data;

final readonly class GameImportOptions
{
    public function __construct(
        public bool $fresh = false,
        public bool $freshWithVersions = false,
        public ?string $userEmail = null,
        public bool $createVersion = false,
        public ?string $version = null,
    ) {}
}
