<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;

final class QueryCounter
{
    /** @var list<string> */
    private array $queries = [];

    public function __construct()
    {
        DB::listen(function (QueryExecuted $query): void {
            if (! str_contains(mb_strtolower($query->sql), 'sessions')) {
                $this->queries[] = $query->sql;
            }
        });
    }

    public function reset(): void
    {
        $this->queries = [];
    }

    public function count(): int
    {
        return count($this->queries);
    }

    /**
     * @return list<string>
     */
    public function sql(): array
    {
        return $this->queries;
    }

    /**
     * @param  callable(string): bool  $filter
     * @return list<string>
     */
    public function matching(callable $filter): array
    {
        return array_values(array_filter($this->queries, $filter));
    }
}
