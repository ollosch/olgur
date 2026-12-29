<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Module;
use App\Models\ModuleVersion;
use App\Models\Rule;
use App\Models\System;
use Illuminate\Support\Facades\DB;

final class RuleNumberIntegrity
{
    /**
     * Serialize Rule-number writers for one System. Every import, release, and
     * draft Rule-number mutation acquires this same row lock before checking or
     * writing, so a pre-check cannot be invalidated by a concurrent writer.
     */
    public function lockSystem(System $system): System
    {
        return System::query()->whereKey($system->id)->lockForUpdate()->firstOrFail();
    }

    /**
     * Rule numbers owned by more than one Module in the actual database state.
     * This is the post-import verification path and therefore uses the same
     * collation as MariaDB Rule comparisons.
     *
     * @return array<int, string>
     */
    public function duplicateNumbersForSystem(System $system): array
    {
        $moduleIds = $system->modules()->pluck('id')->all();

        if ($moduleIds === []) {
            return [];
        }

        $placeholders = implode(',', array_fill(0, count($moduleIds), '?'));
        $expression = $this->collatedNumber('number');
        $sql = sprintf(
            'SELECT MIN(%s) AS collated_number FROM rules WHERE module_id IN (%s) GROUP BY %s HAVING COUNT(*) > 1',
            $expression,
            $placeholders,
            $expression,
        );

        /** @var array<int, object{collated_number: string}> $rows */
        $rows = DB::select($sql, $moduleIds);
        $numbers = array_map(
            static fn (object $row): string => (string) $row->collated_number,
            $rows,
        );

        return array_values(array_unique($numbers));
    }

    /**
     * Whether a Rule number already exists in another Module of a global-number
     * System. Callers must hold the System row lock.
     */
    public function hasCrossModuleDuplicate(
        System $system,
        Module $module,
        string $number,
    ): bool {
        if ($system->config?->globalRuleNumbers !== true) {
            return false;
        }

        $siblingModuleIds = Module::query()
            ->where('system_id', $system->id)
            ->whereKeyNot($module->id)
            ->pluck('id')
            ->all();

        if ($siblingModuleIds === []) {
            return false;
        }

        $placeholders = implode(',', array_fill(0, count($siblingModuleIds), '?'));
        $sql = sprintf(
            'SELECT 1 FROM rules WHERE module_id IN (%s) AND %s = ? LIMIT 1',
            $placeholders,
            $this->collatedNumber('number'),
        );

        return DB::select($sql, [...$siblingModuleIds, $number]) !== [];
    }

    /**
     * Whether a Rule number already exists in this Module, excluding the Rule
     * being updated. Callers must hold the Module row lock.
     */
    public function hasSameModuleDuplicate(
        Module $module,
        string $number,
        ?Rule $ignore = null,
    ): bool {
        $conditions = [
            'module_id = ?',
            $this->collatedNumber('number').' = ?',
        ];
        /** @var array<int, string> $bindings */
        $bindings = [$module->id, $number];

        if ($ignore instanceof Rule) {
            $conditions[] = 'id <> ?';
            $bindings[] = $ignore->id;
        }

        $sql = 'SELECT 1 FROM rules WHERE '.implode(' AND ', $conditions).' LIMIT 1';

        return DB::select($sql, $bindings) !== [];
    }

    /**
     * Find proposed Rule numbers that collide with another Module's latest
     * released snapshot. Comparison happens in SQL so it follows the Rule
     * number column's configured collation. Local-number Systems never report
     * conflicts.
     *
     * @param  array<int, string>  $proposedNumbers
     * @return array<int, string>
     */
    public function conflictsWithLatestReleases(Module $module, array $proposedNumbers): array
    {
        $system = $module->system()->first();

        if ($system?->config?->globalRuleNumbers !== true || $proposedNumbers === []) {
            return [];
        }

        $orderBy = implode(', ', array_map(
            static fn (string $column): string => 'mv.'.$column.' DESC',
            ModuleVersion::latestReleaseOrderColumns(),
        ));
        $sql = <<<SQL
            SELECT ranked_versions.id
            FROM (
                SELECT mv.id,
                       ROW_NUMBER() OVER (
                           PARTITION BY mv.module_id
                           ORDER BY {$orderBy}
                       ) AS release_rank
                FROM module_versions mv
                INNER JOIN modules m ON m.id = mv.module_id
                WHERE m.system_id = ? AND m.id <> ? AND mv.released_at IS NOT NULL
            ) AS ranked_versions
            WHERE ranked_versions.release_rank = 1
            SQL;

        /** @var array<int, object{id: string}> $rows */
        $rows = DB::select($sql, [$system->id, $module->id]);
        /** @var array<int, string> $latestVersionIds */
        $latestVersionIds = array_map(
            static fn (object $row): string => (string) $row->id,
            $rows,
        );

        if ($latestVersionIds === []) {
            return [];
        }

        $versionPlaceholders = implode(',', array_fill(0, count($latestVersionIds), '?'));
        /** @var array<int, string> $conflicts */
        $conflicts = [];

        // SQLite bounds compound-select terms, while ASL Core can exceed 3,000
        // Rules. Chunking keeps the same collation-aware comparison without a
        // giant IN list or volatile temporary schema.
        foreach (array_chunk($proposedNumbers, 400) as $chunk) {
            $numberPlaceholders = implode(',', array_fill(0, count($chunk), '?'));
            $sql = sprintf(
                'SELECT DISTINCT rv.number FROM rule_versions rv WHERE rv.module_version_id IN (%s) AND %s IN (%s)',
                $versionPlaceholders,
                $this->collatedNumber('rv.number'),
                $numberPlaceholders,
            );

            /** @var array<int, object{number: string}> $rows */
            $rows = DB::select($sql, [...$latestVersionIds, ...$chunk]);
            $conflicts = [
                ...$conflicts,
                ...array_map(static fn (object $row): string => (string) $row->number, $rows),
            ];
        }

        return array_values(array_unique($conflicts));
    }

    /**
     * Use the project's MariaDB Rule-number collation in production and a
     * case-insensitive equivalent on the SQLite test connection.
     */
    private function collatedNumber(string $expression): string
    {
        $driver = DB::connection()->getDriverName();

        return match (true) {
            in_array($driver, ['mysql', 'mariadb'], true) => $expression.' COLLATE utf8mb4_unicode_ci',
            $driver === 'sqlite' => $expression.' COLLATE NOCASE',
            default => $expression,
        };
    }
}
