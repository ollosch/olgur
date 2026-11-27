<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * One-off data repairs backing the "exactly one core module per system"
 * invariant. Kept outside the migration so the repair logic can be tested
 * directly (migrations are not part of the coverage source set).
 */
final class CoreModuleInvariant
{
    /**
     * Give every system without a core module exactly one empty core.
     *
     * An existing module whose slug is already `core` is promoted rather than
     * duplicated. Systems with no modules at all get a freshly inserted core.
     *
     * @return int The number of systems backfilled.
     */
    public function backfillMissingCores(): int
    {
        $now = now();

        /** @var Collection<int, mixed> $systemIds */
        $systemIds = DB::table('systems')
            ->whereNotExists(function (Builder $query): void {
                $query->select(DB::raw(1))
                    ->from('modules')
                    ->whereColumn('modules.system_id', 'systems.id')
                    ->where('modules.is_core', true);
            })
            ->pluck('id');

        $backfilled = 0;

        foreach ($systemIds as $systemId) {
            assert(is_string($systemId));

            $existingId = DB::table('modules')
                ->where('system_id', $systemId)
                ->where('slug', 'core')
                ->value('id');

            if ($existingId !== null) {
                DB::table('modules')
                    ->where('id', $existingId)
                    ->update([
                        'is_core' => true,
                        'sort_order' => 0,
                        'updated_at' => $now,
                    ]);
            } else {
                DB::table('modules')->insert([
                    'id' => Str::lower((string) Str::ulid()),
                    'system_id' => $systemId,
                    'slug' => 'core',
                    'name' => 'Core',
                    'description' => '',
                    'config' => '[]',
                    'is_core' => true,
                    'sort_order' => 0,
                    'draft_revision' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $backfilled++;
        }

        return $backfilled;
    }

    /**
     * Keep a single core per system, preferring the lowest sort order.
     *
     * @return int The number of surplus core modules cleared.
     */
    public function reconcileMultipleCores(): int
    {
        $now = now();

        /** @var Collection<int, mixed> $systemIds */
        $systemIds = DB::table('modules')
            ->select('system_id')
            ->where('is_core', true)
            ->groupBy('system_id')
            ->havingRaw('COUNT(*) > 1')
            ->pluck('system_id');

        $cleared = 0;

        foreach ($systemIds as $systemId) {
            assert(is_string($systemId));

            /** @var Collection<int, mixed> $coreIds */
            $coreIds = DB::table('modules')
                ->where('system_id', $systemId)
                ->where('is_core', true)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->pluck('id');

            // Keep the first (lowest sort_order, then ULID) as the sole core.
            $coreIds->shift();

            $surplus = $coreIds->all();

            DB::table('modules')
                ->whereIn('id', $surplus)
                ->update([
                    'is_core' => false,
                    'updated_at' => $now,
                ]);

            $cleared += count($surplus);
        }

        return $cleared;
    }
}
