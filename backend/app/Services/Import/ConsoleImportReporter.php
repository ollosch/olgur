<?php

declare(strict_types=1);

namespace App\Services\Import;

use Illuminate\Console\Command;

final readonly class ConsoleImportReporter implements ImportReporter
{
    public function __construct(private Command $command) {}

    public function line(string $message): void
    {
        $this->command->line($message);
    }

    public function info(string $message): void
    {
        $this->command->info($message);
    }

    public function warn(string $message): void
    {
        $this->command->warn($message);
    }

    public function error(string $message): void
    {
        $this->command->error($message);
    }
}
