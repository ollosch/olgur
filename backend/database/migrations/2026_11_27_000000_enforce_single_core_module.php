<?php

declare(strict_types=1);

use App\Services\CoreModuleInvariant;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $invariant = new CoreModuleInvariant();
        $invariant->backfillMissingCores();
        $invariant->reconcileMultipleCores();

        // A numeric generated flag lets a composite unique index enforce "at
        // most one core" while leaving non-core rows (NULL) unconstrained.
        // String generated columns cannot be indexed on MariaDB 13.
        Schema::table('modules', function (Blueprint $table): void {
            $table->tinyInteger('core_flag')->virtualAs('NULLIF(is_core, 0)');
        });

        Schema::table('modules', function (Blueprint $table): void {
            $table->unique(['system_id', 'core_flag']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('modules', function (Blueprint $table): void {
            $table->dropUnique(['system_id', 'core_flag']);
        });

        Schema::table('modules', function (Blueprint $table): void {
            $table->dropColumn('core_flag');
        });
    }
};
