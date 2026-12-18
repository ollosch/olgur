<?php

declare(strict_types=1);

namespace App\Services;

use DomainException;
use Symfony\Component\Yaml\Exception\ParseException;
use Symfony\Component\Yaml\Yaml;

/**
 * Compiles compact YAML table sources into canonical Table JSON rows.
 */
final readonly class TableSourceCompiler
{
    public function __construct(private TableContentValidator $validator = new TableContentValidator()) {}

    /**
     * @return array<int, array{slug: string, name: string, content: array<string, mixed>}>
     */
    public function compilePath(string $path): array
    {
        if (is_file($path)) {
            $tables = [$this->compileFile($path)];
        } elseif (is_dir($path)) {
            $directory = mb_rtrim($path, '/');
            /** @var list<string> $yamlFiles */
            $yamlFiles = glob($directory.'/*.yaml') ?: [];
            /** @var list<string> $ymlFiles */
            $ymlFiles = glob($directory.'/*.yml') ?: [];
            $files = [...$yamlFiles, ...$ymlFiles];
            sort($files);

            if ($files === []) {
                throw new DomainException(sprintf('No YAML table sources found in: %s', $path));
            }

            $tables = [];

            foreach ($files as $file) {
                $tables[] = $this->compileFile($file);
            }
        } else {
            throw new DomainException(sprintf('Table source not found: %s', $path));
        }

        usort($tables, fn (array $left, array $right): int => strcmp($left['slug'], $right['slug']));

        $seen = [];

        foreach ($tables as $table) {
            if (isset($seen[$table['slug']])) {
                throw new DomainException(sprintf('Duplicate table slug "%s" in %s', $table['slug'], $path));
            }

            $seen[$table['slug']] = true;
        }

        return $tables;
    }

    /**
     * @return array{slug: string, name: string, content: array<string, mixed>}
     */
    public function compileFile(string $path): array
    {
        try {
            $parsed = Yaml::parseFile($path);
        } catch (ParseException $parseException) {
            throw new DomainException(
                sprintf('Could not parse YAML table source %s: %s', $path, $parseException->getMessage()),
                0,
                $parseException,
            );
        }

        if (! is_array($parsed) || array_is_list($parsed) && $parsed !== []) {
            throw new DomainException(sprintf('Invalid table source %s: must be a mapping.', $path));
        }

        $allowedKeys = ['slug', 'name', 'title', 'notes', 'contexts', 'blocks'];

        foreach (array_keys($parsed) as $key) {
            if (! is_string($key) || ! in_array($key, $allowedKeys, true)) {
                throw new DomainException(sprintf(
                    'Invalid table source %s: unknown key "%s".',
                    $path,
                    is_string($key) ? $key : (string) $key,
                ));
            }
        }

        foreach (['slug', 'name', 'title', 'blocks'] as $requiredKey) {
            if (! array_key_exists($requiredKey, $parsed)) {
                throw new DomainException(sprintf(
                    'Invalid table source %s: %s is required.',
                    $path,
                    $requiredKey,
                ));
            }
        }

        $slug = $parsed['slug'];

        if (! is_string($slug) || preg_match(TableContentValidator::ID_PATTERN, $slug) !== 1) {
            throw new DomainException(sprintf('Invalid table source %s: slug must be a kebab-case id.', $path));
        }

        $name = $parsed['name'];

        if (! is_string($name) || mb_trim($name) === '') {
            throw new DomainException(sprintf(
                'Invalid table source %s: name must be a non-empty string.',
                $path,
            ));
        }

        $content = [
            'title' => $parsed['title'],
            'notes' => $parsed['notes'] ?? [],
        ];

        if (array_key_exists('contexts', $parsed)) {
            $content['contexts'] = $parsed['contexts'];
        }

        $content['blocks'] = $parsed['blocks'];

        try {
            $this->validator->assertValid($content);
        } catch (DomainException $domainException) {
            throw new DomainException(
                sprintf('Invalid table source %s: %s', $path, $domainException->getMessage()),
                0,
                $domainException,
            );
        }

        return [
            'slug' => $slug,
            'name' => $name,
            'content' => $this->canonicalContent($content),
        ];
    }

    /**
     * @param  array<int, array{slug: string, name: string, content: array<string, mixed>}>  $tables
     */
    public function encode(array $tables): string
    {
        return json_encode(
            $tables,
            JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        )."\n";
    }

    /**
     * @param  array<string, mixed>  $content
     * @return array<string, mixed>
     */
    private function canonicalContent(array $content): array
    {
        /** @var list<array<string, mixed>> $notes */
        $notes = $content['notes'];
        /** @var list<array<string, mixed>> $blocks */
        $blocks = $content['blocks'];

        $canonical = [
            'title' => $content['title'],
            'notes' => array_map($this->canonicalNote(...), $notes),
        ];

        if (array_key_exists('contexts', $content)) {
            /** @var list<array<string, mixed>> $contexts */
            $contexts = $content['contexts'];
            $canonical['contexts'] = array_map($this->canonicalContext(...), $contexts);
        }

        $canonical['blocks'] = array_map($this->canonicalBlock(...), $blocks);

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    private function canonicalContext(array $context): array
    {
        $canonical = [
            'id' => $context['id'],
            'label' => $context['label'],
            'type' => $context['type'],
        ];

        if ($context['type'] === 'choice') {
            /** @var list<array<string, mixed>> $choices */
            $choices = $context['choices'];
            $canonical['choices'] = array_map($this->canonicalContextChoice(...), $choices);

            return $canonical;
        }

        foreach (['min', 'max'] as $optionalKey) {
            if (array_key_exists($optionalKey, $context)) {
                $canonical[$optionalKey] = $context[$optionalKey];
            }
        }

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $choice
     * @return array<string, mixed>
     */
    private function canonicalContextChoice(array $choice): array
    {
        $canonical = [
            'value' => $choice['value'],
            'label' => $choice['label'],
        ];

        foreach (['min', 'max'] as $optionalKey) {
            if (array_key_exists($optionalKey, $choice)) {
                $canonical[$optionalKey] = $choice[$optionalKey];
            }
        }

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $note
     * @return array<string, mixed>
     */
    private function canonicalNote(array $note): array
    {
        $canonical = ['id' => $note['id']];

        foreach (['marker', 'text', 'style'] as $optionalKey) {
            if (array_key_exists($optionalKey, $note)) {
                $canonical[$optionalKey] = $note[$optionalKey];
            }
        }

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $block
     * @return array<string, mixed>
     */
    private function canonicalBlock(array $block): array
    {
        return $block['kind'] === 'modifier_list'
            ? $this->canonicalModifierList($block)
            : $this->canonicalGrid($block);
    }

    /**
     * @param  array<string, mixed>  $block
     * @return array<string, mixed>
     */
    private function canonicalModifierList(array $block): array
    {
        /** @var list<array<string, mixed>> $columns */
        $columns = $block['columns'];
        /** @var list<array<string, mixed>> $entries */
        $entries = $block['entries'];

        return [
            'id' => $block['id'],
            'kind' => 'modifier_list',
            'title' => $block['title'],
            'columns' => array_map(
                fn (array $column): array => ['field' => $column['field'], 'label' => $column['label']],
                $columns,
            ),
            'entries' => array_map($this->canonicalModifierEntry(...), $entries),
        ];
    }

    /**
     * @param  array<string, mixed>  $entry
     * @return array<string, mixed>
     */
    private function canonicalModifierEntry(array $entry): array
    {
        $canonical = [
            'id' => $entry['id'],
            'label' => $entry['label'],
            'value' => $entry['value'],
        ];

        if (array_key_exists('style', $entry)) {
            $canonical['style'] = $entry['style'];
        }

        $this->appendRefs($canonical, $entry);

        if (array_key_exists('picker', $entry)) {
            /** @var array<string, mixed> $picker */
            $picker = $entry['picker'];
            $canonical['picker'] = $this->canonicalPicker($picker);
        }

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $block
     * @return array<string, mixed>
     */
    private function canonicalGrid(array $block): array
    {
        /** @var list<string> $columns */
        $columns = $block['columns'];
        /** @var list<array<string, mixed>> $header */
        $header = $block['header'];
        /** @var list<array<string, mixed>> $rows */
        $rows = $block['rows'];

        return [
            'id' => $block['id'],
            'kind' => 'grid',
            'title' => $block['title'],
            'columns' => $columns,
            'header' => array_map($this->canonicalHeaderRow(...), $header),
            'rows' => array_map($this->canonicalGridRow(...), $rows),
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function canonicalHeaderRow(array $row): array
    {
        $canonical = [];

        if (array_key_exists('id', $row)) {
            $canonical['id'] = $row['id'];
        }

        $canonical['label'] = $row['label'];

        /** @var list<array<string, mixed>> $cells */
        $cells = $row['cells'];

        $canonical['cells'] = array_map(
            $this->canonicalHeaderCell(...),
            $cells,
        );

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $cell
     * @return array<string, mixed>
     */
    private function canonicalHeaderCell(array $cell): array
    {
        $canonical = [
            'col' => $cell['col'],
            'value' => $cell['value'],
        ];

        foreach (['span', 'style'] as $optionalKey) {
            if (array_key_exists($optionalKey, $cell)) {
                $canonical[$optionalKey] = $cell[$optionalKey];
            }
        }

        $this->appendRefs($canonical, $cell);

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function canonicalGridRow(array $row): array
    {
        /** @var list<mixed> $cells */
        $cells = $row['cells'];

        $canonical = [
            'id' => $row['id'],
            'label' => $row['label'],
            'cells' => array_map($this->canonicalGridCell(...), $cells),
        ];

        $this->appendRefs($canonical, $row);

        if (array_key_exists('style', $row)) {
            $canonical['style'] = $row['style'];
        }

        if (array_key_exists('picker', $row)) {
            /** @var array<string, mixed> $picker */
            $picker = $row['picker'];
            $canonical['picker'] = $this->canonicalPicker($picker);
        }

        return $canonical;
    }

    private function canonicalGridCell(mixed $cell): mixed
    {
        if (! is_array($cell)) {
            return $cell;
        }

        if (array_key_exists('parts', $cell)) {
            /** @var list<array<string, mixed>> $parts */
            $parts = $cell['parts'];

            return [
                'parts' => array_map($this->canonicalCellPart(...), $parts),
            ];
        }

        $canonical = ['value' => $cell['value']];

        if (array_key_exists('style', $cell)) {
            $canonical['style'] = $cell['style'];
        }

        $this->appendRefs($canonical, $cell);

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $part
     * @return array<string, mixed>
     */
    private function canonicalCellPart(array $part): array
    {
        $canonical = [
            'key' => $part['key'],
            'value' => $part['value'],
        ];

        if (array_key_exists('style', $part)) {
            $canonical['style'] = $part['style'];
        }

        $this->appendRefs($canonical, $part);

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $picker
     * @return array<string, mixed>
     */
    private function canonicalPicker(array $picker): array
    {
        if ($picker['type'] === 'fixed') {
            return ['type' => 'fixed', 'value' => $picker['value']];
        }

        if ($picker['type'] === 'choice') {
            /** @var list<array<string, mixed>> $options */
            $options = $picker['options'];

            return [
                'type' => 'choice',
                'options' => array_map(
                    fn (array $option): array => [
                        'id' => $option['id'],
                        'label' => $option['label'],
                        'value' => $option['value'],
                    ],
                    $options,
                ),
            ];
        }

        if ($picker['type'] === 'quantity') {
            return ['type' => 'quantity', 'per_unit' => $picker['per_unit']];
        }

        $canonical = [
            'type' => 'context_lookup',
            'context' => $picker['context'],
        ];

        if (array_key_exists('values', $picker)) {
            $canonical['values'] = $picker['values'];
        }

        return $canonical;
    }

    /**
     * @param  array<string, mixed>  $canonical
     * @param  array<mixed>  $source
     */
    private function appendRefs(array &$canonical, array $source): void
    {
        if (array_key_exists('refs', $source) && $source['refs'] !== []) {
            /** @var list<string> $refs */
            $refs = $source['refs'];
            $canonical['refs'] = $refs;
        }
    }
}
