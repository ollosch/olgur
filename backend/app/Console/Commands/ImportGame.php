<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Console\Commands\Concerns\RefusesInProduction;
use App\Data\GameImportOptions;
use App\Services\Import\ConsoleImportReporter;
use App\Services\Import\GameImporter;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Description('Import a full game system from a directory containing an index.json manifest')]
#[Signature('import:game
        {path : Path to a game data directory (must contain index.json)}
        {--user=ollo@olgur.de : Email address of a user to make admin of the imported system}
        {--fresh : Delete existing rules and index entries before importing}
        {--fresh-with-versions : Delete existing released versions, snapshots, and pending draft changes before a fresh import}
        {--create-version= : Release every module in the system as a version. Pass a value (e.g. --create-version=1.0) or omit for "0.1"}')]
final class ImportGame extends Command
{
    use RefusesInProduction;

    public function __construct(
        private readonly GameImporter $importer,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        $refused = $this->refuseInProduction();

        if ($refused !== null) {
            return $refused;
        }

        $rawUserEmail = $this->option('user');
        $rawVersion = $this->option('create-version');

        $options = new GameImportOptions(
            fresh: (bool) $this->option('fresh'),
            freshWithVersions: (bool) $this->option('fresh-with-versions'),
            userEmail: is_string($rawUserEmail) ? $rawUserEmail : null,
            createVersion: $this->input->hasParameterOption('--create-version'),
            version: is_string($rawVersion) && $rawVersion !== '' ? $rawVersion : null,
        );

        $success = $this->importer->execute(
            (string) $this->argument('path'),
            $options,
            new ConsoleImportReporter($this),
        );

        return $success ? self::SUCCESS : self::FAILURE;
    }
}
