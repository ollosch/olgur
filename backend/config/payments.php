<?php

declare(strict_types=1);

return [

    /*
    |--------------------------------------------------------------------------
    | Stubbed Payments
    |--------------------------------------------------------------------------
    |
    | When enabled, users may self-serve entitlements (join a system, subscribe
    | or unsubscribe to a module) without a real payment integration. The
    | payment step is simulated in the UI, but the resulting memberships and
    | subscriptions are real. Keep this disabled in production until a real
    | payment provider is wired up.
    |
    */

    'stubbed' => (bool) env('PAYMENTS_STUBBED', false),

];
