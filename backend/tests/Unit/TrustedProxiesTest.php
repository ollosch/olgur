<?php

declare(strict_types=1);

use App\Support\TrustedProxies;

test('parses comma-separated IP and CIDR values with surrounding whitespace trimmed', function (): void {
    expect(TrustedProxies::parse(' 10.0.0.1 , 172.18.0.0/16 ,, fd00::1 , fd00::/8 '))
        ->toBe(['10.0.0.1', '172.18.0.0/16', 'fd00::1', 'fd00::/8']);
});

test('returns an empty list when no proxies are configured', function (): void {
    expect(TrustedProxies::parse(''))
        ->toBe([]);

    expect(TrustedProxies::parse('   '))
        ->toBe([]);
});

test('ignores wildcard and invalid proxy entries', function (): void {
    expect(TrustedProxies::parse('*, 10.0.0.1, not-an-ip, 10.0.0.0/33, 10.0.0.0/, 10.0.0.0/abc, 1.2.3.4/8/9, ::/129'))
        ->toBe(['10.0.0.1']);
});
