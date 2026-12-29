<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('index_entries', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('module_id')->constrained()->cascadeOnDelete();
            // VARCHAR rather than CHAR: MariaDB 13 rejects generated-column
            // expressions referencing CHAR columns, and the self-FK accepts
            // the type and collation match to the CHAR(26) primary key.
            $table->string('parent_id', 26)->nullable()->index();

            // utf8mb4_bin = case-sensitive on MariaDB/MySQL; SQLite is already case-sensitive
            $col = $table->string('term');
            if (DB::getDriverName() !== 'sqlite') {
                $col->collation('utf8mb4_bin');
            }

            $table->text('definition')->default('');
            $table->text('notes')->default('');
            $table->json('relations')->default('{}');
            $table->timestamps();

            // Unique per (module, parent, term), including root entries. NULL
            // parent_id values are distinct in composite unique indexes on
            // MariaDB and SQLite, so a generated key treats every root alike.
            $table->string('parent_key', 26)->storedAs("coalesce(parent_id, '')");
            $table->unique(['module_id', 'parent_key', 'term']);
        });

        // Self-referential FK must be added after the table is created
        Schema::table('index_entries', function (Blueprint $table): void {
            $table->foreign('parent_id')->references('id')->on('index_entries')->cascadeOnDelete();
        });
    }
};
