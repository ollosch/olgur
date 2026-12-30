<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Console\Commands\Concerns\RefusesInProduction;
use App\Services\TableSourceCompiler;
use DomainException;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

#[Description('Compile YAML table sources into canonical table JSON')]
#[Signature('tables:compile
        {source? : YAML source file or directory (relative to backend root)}
        {--output= : Output JSON path (relative to backend root)}')]
final class CompileTables extends Command
{
    use RefusesInProduction;

    public function __construct(private readonly TableSourceCompiler $compiler)
    {
        parent::__construct();
    }

    public function handle(): int
    {
        $refused = $this->refuseInProduction();

        if ($refused !== null) {
            return $refused;
        }

        $sourceArgument = $this->argument('source');
        $source = is_string($sourceArgument) && $sourceArgument !== ''
            ? $sourceArgument
            : 'resources/tables/asl';

        $outputOption = $this->option('output');
        $output = is_string($outputOption) && $outputOption !== ''
            ? $outputOption
            : 'data/asl/asl_tables.json';

        $sourcePath = $this->resolvePath($source);
        $outputPath = $this->resolvePath($output);

        try {
            $tables = $this->compiler->compilePath($sourcePath);
        } catch (DomainException $domainException) {
            $this->error($domainException->getMessage());

            return self::FAILURE;
        }

        File::ensureDirectoryExists(dirname($outputPath));
        File::put($outputPath, $this->compiler->encode($tables));

        $this->info(sprintf('Compiled %d table(s) to %s.', count($tables), $outputPath));

        return self::SUCCESS;
    }

    private function resolvePath(string $path): string
    {
        return str_starts_with($path, '/') ? $path : base_path($path);
    }
}
