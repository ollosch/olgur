<?php

declare(strict_types=1);

namespace App\Enums;

enum BrokenReferenceReason: string
{
    case UnknownNumber = 'unknown_number';
    case UnknownSlug = 'unknown_slug';
    case ReversedRange = 'reversed_range';
    case InvalidRange = 'invalid_range';
}
