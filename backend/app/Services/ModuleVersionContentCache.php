<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\ModuleVersion;
use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * Caches released-version content payloads by version, revision, and content
 * kind with a bounded lifetime. Back-edits retire the superseded revision's
 * keys so the new revision is served immediately.
 */
final readonly class ModuleVersionContentCache
{
    private const int TTL_HOURS = 24;

    /** @var list<string> */
    private const array KINDS = ['rules', 'index', 'game-data'];

    /**
     * @param  Closure(): array<int, array<string, mixed>>  $resolver
     * @return array<int, array<string, mixed>>
     */
    public function remember(ModuleVersion $version, string $kind, Closure $resolver): array
    {
        /** @var array<int, array<string, mixed>> $payload */
        $payload = Cache::remember(
            $this->key($version->id, $version->revision, $kind),
            now()->addHours(self::TTL_HOURS),
            $resolver,
        );

        return $payload;
    }

    public function forgetRevision(string $versionId, int $revision): void
    {
        foreach (self::KINDS as $kind) {
            Cache::forget($this->key($versionId, $revision, $kind));
        }
    }

    private function key(string $versionId, int $revision, string $kind): string
    {
        return sprintf('version-content:%s:%d:%s', $versionId, $revision, $kind);
    }
}
