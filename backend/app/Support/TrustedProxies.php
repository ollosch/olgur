<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Parses the explicit TRUSTED_PROXIES allow-list (comma-separated IPs/CIDRs).
 *
 * Blank and invalid entries, including accidental wildcards, are dropped so
 * forwarded headers can only be honored from explicitly configured peers.
 */
final class TrustedProxies
{
    /**
     * @return list<string>
     */
    public static function parse(string $value): array
    {
        $proxies = [];

        foreach (explode(',', $value) as $entry) {
            $proxy = mb_trim($entry);

            if ($proxy !== '' && self::isValidIpOrCidr($proxy)) {
                $proxies[] = $proxy;
            }
        }

        return $proxies;
    }

    private static function isValidIpOrCidr(string $proxy): bool
    {
        $parts = explode('/', $proxy);

        if (count($parts) > 2) {
            return false;
        }

        $address = $parts[0];

        if (filter_var($address, FILTER_VALIDATE_IP) === false) {
            return false;
        }

        if (count($parts) === 1) {
            return true;
        }

        $prefix = $parts[1];

        if ($prefix === '' || ! ctype_digit($prefix)) {
            return false;
        }

        $maxPrefix = filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false ? 32 : 128;

        return (int) $prefix <= $maxPrefix;
    }
}
