<?php

declare(strict_types=1);

namespace App\Data;

use App\Enums\GameDataType;

final readonly class GameImportModule
{
    /** @var array<string, GameDataType> */
    public const array GAME_DATA_TYPES = [
        'vehicles' => GameDataType::Vehicle,
        'ordnance' => GameDataType::Ordnance,
        'sop' => GameDataType::Sop,
        'formations' => GameDataType::Formation,
    ];

    /**
     * @param  array<string, string>  $gameDataFiles  keyed by manifest key ('vehicles', 'ordnance', 'sop', 'formations')
     */
    public function __construct(
        public string $slug,
        public string $name,
        public bool $isCore,
        public string $rulesFile,
        public string $indexFile,
        public array $gameDataFiles,
        public string $tablesFile,
    ) {}
}
