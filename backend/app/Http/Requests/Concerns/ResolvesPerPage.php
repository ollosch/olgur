<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use Illuminate\Http\Request;

/**
 * Shared `per_page` contract for paginated listings.
 *
 * `per_page` is optional and must be a positive integer when present
 * (invalid values return 422); values above the endpoint maximum are clamped
 * to that maximum. Unknown query parameters are ignored.
 */
trait ResolvesPerPage
{
    protected function perPage(Request $request, int $default, int $max): int
    {
        /** @var array<string, mixed> $validated */
        $validated = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $requested = $validated['per_page'] ?? $default;
        $perPage = is_numeric($requested) ? (int) $requested : $default;

        return min($perPage, $max);
    }
}
