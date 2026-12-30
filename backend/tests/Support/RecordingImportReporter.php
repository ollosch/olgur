<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Services\Import\ImportReporter;

final class RecordingImportReporter implements ImportReporter
{
    /** @var list<string> */
    public array $messages = [];

    public function line(string $message): void
    {
        $this->messages[] = $message;
    }

    public function info(string $message): void
    {
        $this->messages[] = $message;
    }

    public function warn(string $message): void
    {
        $this->messages[] = $message;
    }

    public function error(string $message): void
    {
        $this->messages[] = $message;
    }
}
