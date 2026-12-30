<?php

declare(strict_types=1);

namespace App\Console\Commands\Concerns;

use Illuminate\Console\Command;

/**
 * @phpstan-require-extends Command
 */
trait RefusesInProduction
{
    /**
     * Refuse to run a mutating command in production before any I/O.
     */
    protected function refuseInProduction(): ?int
    {
        if (! app()->isProduction()) {
            return null;
        }

        $this->error(($this->getName() ?? 'This command').' is disabled in production.');

        return self::FAILURE;
    }
}
