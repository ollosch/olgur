<?php

declare(strict_types=1);

namespace Tests\Support;

use Tests\TestCase;

final class ApiRoutes
{
    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function systemRoot(): array
    {
        return [
            'index' => ['getJson', '/api/systems'],
            'store' => ['postJson', '/api/systems'],
            'show' => ['getJson', '/api/systems/fake-id'],
            'update' => ['patchJson', '/api/systems/fake-id'],
            'destroy' => ['deleteJson', '/api/systems/fake-id'],
        ];
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function systemCollection(string $collection, string $itemPlaceholder): array
    {
        $base = '/api/systems/{system}/'.$collection;

        return self::resourceRoutes($base, $itemPlaceholder);
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function moduleCollection(string $collection, string $itemPlaceholder): array
    {
        $base = '/api/systems/{system}/modules/{module}/'.$collection;

        return self::resourceRoutes($base, $itemPlaceholder);
    }

    /**
     * @param  array<string, string>  $replacements
     */
    public static function assertUnauthenticated(
        TestCase $test,
        string $method,
        string $path,
        array $replacements = [],
    ): void {
        $url = strtr($path, $replacements);

        $test->{$method}($url)->assertUnauthorized();
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    private static function resourceRoutes(string $base, string $itemPlaceholder): array
    {
        return [
            'index' => ['getJson', $base],
            'store' => ['postJson', $base],
            'update' => ['patchJson', $base.'/{'.$itemPlaceholder.'}'],
            'destroy' => ['deleteJson', $base.'/{'.$itemPlaceholder.'}'],
        ];
    }
}
