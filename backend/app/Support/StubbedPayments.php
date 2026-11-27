<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Single read point for the stubbed-payments flag.
 *
 * Policies use it to decide whether self-service entitlement is permitted;
 * controllers use it only to decide whether a repeated self-service request is
 * idempotent. The policy remains the authorization authority.
 */
final class StubbedPayments
{
    public static function enabled(): bool
    {
        return (bool) config('payments.stubbed');
    }
}
