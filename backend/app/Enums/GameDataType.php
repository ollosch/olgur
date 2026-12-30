<?php

declare(strict_types=1);

namespace App\Enums;

enum GameDataType: string
{
    case Sop = 'sop';
    case Table = 'table';
    case Ordnance = 'ordnance';
    case Vehicle = 'vehicle';
    case Formation = 'formation';

    /**
     * Game data types eligible for proofreading: generic Tables and the ASL
     * Vehicle and Ordnance records. SOP and Formation are not proofreadable.
     *
     * @return list<string>
     */
    public static function proofreadableValues(): array
    {
        return [self::Table->value, self::Vehicle->value, self::Ordnance->value];
    }

    /**
     * The validation message when a Module already holds one of this kind, or
     * null when the kind may repeat. This is the single source of truth for
     * singleton Game data policy.
     */
    public function singletonMessage(): ?string
    {
        return match ($this) {
            self::Sop => 'This module already has a sequence of play.',
            self::Formation => 'This module already has a formation roster.',
            default => null,
        };
    }
}
