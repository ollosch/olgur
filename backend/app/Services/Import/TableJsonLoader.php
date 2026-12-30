<?php

declare(strict_types=1);

namespace App\Services\Import;

use App\Services\TableContentValidator;
use DomainException;

final readonly class TableJsonLoader
{
    public function __construct(
        private JsonFileReader $jsonReader,
        private TableContentValidator $validator,
    ) {}

    /**
     * @return list<array{slug: string, name: string, content: array<string, mixed>}>
     */
    public function loadFolder(string $folder): array
    {
        if (! is_dir($folder)) {
            throw new DomainException(sprintf('Tables folder not found: %s', $folder));
        }

        $directory = mb_rtrim($folder, '/');
        /** @var list<string> $candidates */
        $candidates = glob($directory.'/*.json') ?: [];
        $files = array_values(array_filter($candidates, is_file(...)));
        sort($files, SORT_STRING);

        if ($files === []) {
            throw new DomainException(sprintf('No table JSON files found in tables folder: %s', $folder));
        }

        $tables = [];
        $seenSlugs = [];
        $errors = [];

        foreach ($files as $file) {
            $rawTable = $this->jsonReader->read($file);
            $slugLabel = is_array($rawTable) && is_string($rawTable['slug'] ?? null)
                ? $rawTable['slug']
                : '<unknown>';
            $schemaErrors = $this->validator->tableErrors($rawTable);

            if ($schemaErrors !== []) {
                foreach ($schemaErrors as $schemaError) {
                    $errors[] = sprintf(
                        'Invalid table schema in %s (table "%s"): %s',
                        $file,
                        $slugLabel,
                        $schemaError,
                    );
                }

                continue;
            }

            /** @var array{slug: string, name: string, content: array<string, mixed>} $table */
            $table = $rawTable;

            if (isset($seenSlugs[$table['slug']])) {
                $errors[] = sprintf(
                    'Invalid table schema in %s (table "%s"): slug duplicates "%s" (also defined in %s)',
                    $file,
                    $table['slug'],
                    $table['slug'],
                    $seenSlugs[$table['slug']],
                );

                continue;
            }

            $seenSlugs[$table['slug']] = $file;
            $tables[] = $table;
        }

        if ($errors !== []) {
            throw new DomainException('Invalid table schema: '.implode('; ', $errors));
        }

        return $tables;
    }
}
