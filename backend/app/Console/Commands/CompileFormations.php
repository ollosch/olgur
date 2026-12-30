<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Console\Commands\Concerns\RefusesInProduction;
use App\Services\FormationRosterCompiler;
use DomainException;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

#[Description('Compile a lean Formation roster from a roster manifest and raw counter archive')]
#[Signature('formations:compile
        {manifest? : Roster manifest JSON path (relative to backend root)}
        {--output= : Output roster JSON path (relative to backend root)}')]
final class CompileFormations extends Command
{
    use RefusesInProduction;

    public function __construct(private readonly FormationRosterCompiler $compiler)
    {
        parent::__construct();
    }

    public function handle(): int
    {
        $refused = $this->refuseInProduction();

        if ($refused !== null) {
            return $refused;
        }

        $manifestArgument = $this->argument('manifest');
        $manifest = is_string($manifestArgument) && $manifestArgument !== ''
            ? $manifestArgument
            : 'data/bcs/Counters/arracourt_roster_manifest.json';

        $outputOption = $this->option('output');
        $output = is_string($outputOption) && $outputOption !== ''
            ? $outputOption
            : 'data/bcs/arracourt_formations.json';

        $manifestPath = $this->resolvePath($manifest);
        $outputPath = $this->resolvePath($output);

        try {
            $rosters = $this->compiler->compilePath($manifestPath);
        } catch (DomainException $domainException) {
            $this->error($domainException->getMessage());

            return self::FAILURE;
        }

        File::ensureDirectoryExists(dirname($outputPath));
        File::put($outputPath, $this->compiler->encode($rosters));

        $this->info(sprintf(
            'Compiled %s to %s.',
            $this->summarize($rosters),
            $outputPath,
        ));

        return self::SUCCESS;
    }

    /**
     * @param  list<array{
     *     id: string,
     *     name: string,
     *     sides: list<array{
     *         id: string,
     *         name: string,
     *         formations: list<array{
     *             id: string,
     *             name: string,
     *             color: string,
     *             intrinsicArtillery: int,
     *             units: list<array<string, mixed>>
     *         }>,
     *         independents: list<array<string, mixed>>
     *     }>
     * }>  $rosters
     */
    private function summarize(array $rosters): string
    {
        $names = [];
        $unitCount = 0;
        $formationCount = 0;

        foreach ($rosters as $roster) {
            $names[] = $roster['name'];

            foreach ($roster['sides'] as $side) {
                $formationCount += count($side['formations']);
                $unitCount += count($side['independents']);

                foreach ($side['formations'] as $formation) {
                    $unitCount += count($formation['units']);
                }
            }
        }

        return sprintf(
            '%s (%d units, %d formations)',
            implode(', ', $names),
            $unitCount,
            $formationCount,
        );
    }

    private function resolvePath(string $path): string
    {
        return str_starts_with($path, '/') ? $path : base_path($path);
    }
}
