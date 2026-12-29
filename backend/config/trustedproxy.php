<?php

declare(strict_types=1);

use App\Support\TrustedProxies;

return [

    /*
    |--------------------------------------------------------------------------
    | Trusted Proxies
    |--------------------------------------------------------------------------
    |
    | Comma-separated IP addresses or CIDR ranges whose forwarded headers are
    | trusted. An empty value trusts no proxy. Wildcards and invalid entries
    | are ignored, so forwarded headers are only honored from known peers.
    |
    */

    'proxies' => TrustedProxies::parse((string) env('TRUSTED_PROXIES', '')),

];
