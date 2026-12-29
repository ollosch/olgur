<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Illuminate\Testing\Fluent\AssertableJson;

function registerTrustedProxyProbe(): void
{
    Route::get('/_test/trusted-proxy', fn (Request $request): array => [
        'ip' => $request->ip(),
        'scheme' => $request->getScheme(),
        'host' => $request->getHost(),
        'url' => url('/probe'),
        'login_url' => route('login'),
        'secure' => $request->secure(),
    ]);
}

test('forwarded headers are ignored when no proxies are configured', function (): void {
    Config::set('trustedproxy.proxies', []);
    registerTrustedProxyProbe();

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.10'])
        ->withHeaders([
            'X-Forwarded-For' => '203.0.113.7',
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'evil.example',
            'X-Forwarded-Port' => '8443',
        ])
        ->getJson('http://internal.test/_test/trusted-proxy')
        ->assertOk()
        ->assertJson([
            'ip' => '198.51.100.10',
            'scheme' => 'http',
            'host' => 'internal.test',
            'url' => 'http://internal.test/probe',
            'login_url' => 'http://internal.test/api/login',
            'secure' => false,
        ]);
});

test('spoofed X-Forwarded-For cannot bypass the login throttle when no proxies are configured', function (): void {
    Config::set('trustedproxy.proxies', []);
    $user = User::factory()->create();

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.10']);

    foreach (range(1, 5) as $attempt) {
        $this->withHeaders(['X-Forwarded-For' => '203.0.113.'.$attempt])
            ->postJson('/api/login', [
                'email' => $user->email,
                'password' => 'wrong-password',
            ])
            ->assertUnprocessable();
    }

    $this->withHeaders(['X-Forwarded-For' => '203.0.113.99'])
        ->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])
        ->assertUnprocessable()
        ->assertJson(
            fn (AssertableJson $json): AssertableJson => $json
                ->where('errors.email.0', fn (string $message): bool => $message !== __('auth.failed'))
                ->etc()
        );

    expect(RateLimiter::attempts(Str::transliterate(Str::lower($user->email).'|198.51.100.10')))
        ->toBe(5)
        ->and(RateLimiter::attempts(Str::transliterate(Str::lower($user->email).'|203.0.113.1')))
        ->toBe(0);
});

test('forwarded headers from an untrusted peer are ignored', function (): void {
    Config::set('trustedproxy.proxies', ['10.0.0.1']);
    registerTrustedProxyProbe();

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.10'])
        ->withHeaders([
            'X-Forwarded-For' => '203.0.113.7',
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'evil.example',
        ])
        ->getJson('http://internal.test/_test/trusted-proxy')
        ->assertOk()
        ->assertJson([
            'ip' => '198.51.100.10',
            'scheme' => 'http',
            'host' => 'internal.test',
            'url' => 'http://internal.test/probe',
            'login_url' => 'http://internal.test/api/login',
            'secure' => false,
        ]);
});

test('forwarded headers from a trusted proxy are honored', function (): void {
    Config::set('trustedproxy.proxies', ['10.0.0.1']);
    registerTrustedProxyProbe();

    $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])
        ->withHeaders([
            'X-Forwarded-For' => '203.0.113.7',
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'api.olgur.test',
        ])
        ->getJson('http://internal.test/_test/trusted-proxy')
        ->assertOk()
        ->assertJson([
            'ip' => '203.0.113.7',
            'scheme' => 'https',
            'host' => 'api.olgur.test',
            'url' => 'https://api.olgur.test/probe',
            'login_url' => 'https://api.olgur.test/api/login',
            'secure' => true,
        ]);
});

test('forwarded headers from a trusted CIDR range are honored', function (): void {
    Config::set('trustedproxy.proxies', ['172.18.0.0/16']);
    registerTrustedProxyProbe();

    $this->withServerVariables(['REMOTE_ADDR' => '172.18.5.4'])
        ->withHeaders([
            'X-Forwarded-For' => '203.0.113.7',
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'api.olgur.test',
        ])
        ->getJson('http://internal.test/_test/trusted-proxy')
        ->assertOk()
        ->assertJson([
            'ip' => '203.0.113.7',
            'scheme' => 'https',
            'host' => 'api.olgur.test',
            'url' => 'https://api.olgur.test/probe',
            'login_url' => 'https://api.olgur.test/api/login',
            'secure' => true,
        ]);
});
