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
}
