<?php

declare(strict_types=1);

namespace App\Services;

use DomainException;

/**
 * Validates the generic Table content contract (title, notes, ordered blocks).
 *
 * The same structural contract is enforced by the YAML source compiler and the
 * importer so malformed table content cannot enter game_data.
 */
final class TableContentValidator
{
    public const string ID_PATTERN = '/^[a-z][a-z0-9-]*$/';

    /** @var list<string> */
    public const array STYLES = [
        'red',
        'orange',
        'amber',
        'yellow',
        'lime',
        'green',
        'emerald',
        'teal',
        'cyan',
        'sky',
        'blue',
        'indigo',
        'violet',
        'purple',
        'fuchsia',
        'pink',
        'rose',
        'gray',
        'muted',
    ];

    /** @var list<string> */
    private array $errors = [];

    /**
     * @return list<string>
     */
    public function errors(mixed $content): array
    {
        $this->errors = [];

        if (! is_array($content)) {
            $this->add('', 'must be an object');

            return $this->errors;
        }

        $this->validateDocument($content, '');

        return $this->errors;
    }

    public function assertValid(mixed $content): void
    {
        $errors = $this->errors($content);

        if ($errors !== []) {
            throw new DomainException('Invalid table content: '.implode('; ', $errors));
        }
    }

    /**
     * @param  array<mixed>  $content
     */
    private function validateDocument(array $content, string $path): void
    {
        if (! $this->checkShape($content, ['title', 'notes', 'blocks'], ['contexts'], $path)) {
            return;
        }

        $this->validateDisplayString($content['title'], $this->join($path, 'title'));
        $noteIds = $this->validateNotes($content['notes'], $this->join($path, 'notes'));
        $contexts = array_key_exists('contexts', $content)
            ? $this->validateContexts($content['contexts'], $this->join($path, 'contexts'))
            : [];
        $this->validateBlocks($content['blocks'], $this->join($path, 'blocks'), $noteIds, $contexts);
    }

    /**
     * @return array<string, array{type: string, choices?: array<string, true>}>
     */
    private function validateContexts(mixed $contexts, string $path): array
    {
        if (! is_array($contexts) || ! array_is_list($contexts)) {
            $this->add($path, 'must be a list');

            return [];
        }

        $validated = [];

        foreach ($contexts as $index => $context) {
            $contextPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($context)) {
                $this->add($contextPath, 'must be an object');

                continue;
            }

            $type = $context['type'] ?? null;
            $required = $type === 'choice' ? ['id', 'label', 'type', 'choices'] : ['id', 'label', 'type'];
            $optional = $type === 'number' ? ['min', 'max'] : [];

            if (! $this->checkShape($context, $required, $optional, $contextPath)) {
                continue;
            }

            if ($type !== 'choice' && $type !== 'number') {
                $this->add($this->join($contextPath, 'type'), 'must be "choice" or "number"');

                continue;
            }

            $id = $this->validateId($context['id'], $this->join($contextPath, 'id'));
            $duplicate = $id !== null && isset($validated[$id]);

            if ($duplicate) {
                $this->add($this->join($contextPath, 'id'), sprintf('duplicates "%s"', $id));
            }

            $this->validateDisplayString($context['label'], $this->join($contextPath, 'label'));

            if ($type === 'choice') {
                $choices = $this->validateContextChoices($context['choices'], $this->join($contextPath, 'choices'));

                if ($id !== null && ! $duplicate) {
                    $validated[$id] = ['type' => 'choice', 'choices' => $choices];
                }

                continue;
            }

            $this->validateBounds($context, $contextPath);

            if ($id !== null && ! $duplicate) {
                $validated[$id] = ['type' => 'number'];
            }
        }

        return $validated;
    }

    /**
     * @return array<string, true>
     */
    private function validateContextChoices(mixed $choices, string $path): array
    {
        if (! is_array($choices) || ! array_is_list($choices)) {
            $this->add($path, 'must be a list');

            return [];
        }

        if ($choices === []) {
            $this->add($path, 'must contain at least one choice');

            return [];
        }

        $validated = [];
        $bounds = [];
        $hasBounds = false;
        $boundsValid = true;

        foreach ($choices as $index => $choice) {
            $choicePath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($choice)) {
                $this->add($choicePath, 'must be an object');
                $boundsValid = false;

                continue;
            }

            if (! $this->checkShape($choice, ['value', 'label'], ['min', 'max'], $choicePath)) {
                $boundsValid = false;

                continue;
            }

            $value = $this->validateId($choice['value'], $this->join($choicePath, 'value'));

            if ($value !== null) {
                if (isset($validated[$value])) {
                    $this->add($this->join($choicePath, 'value'), sprintf('duplicates "%s"', $value));
                } else {
                    $validated[$value] = true;
                }
            }

            $this->validateDisplayString($choice['label'], $this->join($choicePath, 'label'));

            if (array_key_exists('min', $choice) || array_key_exists('max', $choice)) {
                $hasBounds = true;
            }

            $choiceBounds = $this->validateBounds($choice, $choicePath);

            if ($choiceBounds === null) {
                $boundsValid = false;
            } else {
                $bounds[] = $choiceBounds;
            }
        }

        if ($hasBounds && $boundsValid) {
            $this->validateChoiceRangeBounds($bounds, $path);
        }

        return $validated;
    }

    /**
     * @param  array<mixed>  $node
     * @return array{min: int|null, max: int|null}|null
     */
    private function validateBounds(array $node, string $path): ?array
    {
        $min = null;
        $max = null;
        $valid = true;

        if (array_key_exists('min', $node)) {
            if (is_int($node['min'])) {
                $min = $node['min'];
            } else {
                $this->add($this->join($path, 'min'), 'must be an integer');
                $valid = false;
            }
        }

        if (array_key_exists('max', $node)) {
            if (is_int($node['max'])) {
                $max = $node['max'];
            } else {
                $this->add($this->join($path, 'max'), 'must be an integer');
                $valid = false;
            }
        }

        if ($min !== null && $max !== null && $min > $max) {
            $this->add($this->join($path, 'min'), 'must not be greater than max');
            $valid = false;
        }

        return $valid ? ['min' => $min, 'max' => $max] : null;
    }

    /**
     * @param  list<array{min: int|null, max: int|null}>  $bounds
     */
    private function validateChoiceRangeBounds(array $bounds, string $path): void
    {
        $lastIndex = count($bounds) - 1;
        $previousMax = null;

        foreach ($bounds as $index => $choiceBounds) {
            $choicePath = $this->join($path, sprintf('[%d]', $index));
            $min = $choiceBounds['min'];
            $max = $choiceBounds['max'];

            if ($min === null) {
                $this->add($this->join($choicePath, 'min'), 'is required when choices define bounds');
            } elseif ($previousMax !== null && $min !== $previousMax + 1) {
                $message = $min > $previousMax + 1
                    ? sprintf('must be %d to avoid a gap after the previous range', $previousMax + 1)
                    : sprintf('must be %d to be ordered and not overlap the previous range', $previousMax + 1);
                $this->add($this->join($choicePath, 'min'), $message);
            }

            if ($max === null && $index !== $lastIndex) {
                $this->add($this->join($choicePath, 'max'), 'is required on every choice except the last');
            }

            $previousMax = $max;
        }
    }

    /**
     * @return array<string, true>
     */
    private function validateNotes(mixed $notes, string $path): array
    {
        if (! is_array($notes) || ! array_is_list($notes)) {
            $this->add($path, 'must be a list');

            return [];
        }

        $noteIds = [];

        foreach ($notes as $index => $note) {
            $notePath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($note)) {
                $this->add($notePath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($note, ['id'], ['marker', 'text', 'style'], $notePath)) {
                continue;
            }

            $id = $this->validateId($note['id'], $this->join($notePath, 'id'));

            if ($id !== null) {
                if (isset($noteIds[$id])) {
                    $this->add($this->join($notePath, 'id'), sprintf('duplicates "%s"', $id));
                } else {
                    $noteIds[$id] = true;
                }
            }

            $hasMarker = array_key_exists('marker', $note);
            $hasText = array_key_exists('text', $note);

            if (! $hasMarker && ! $hasText) {
                $this->add($notePath, 'must define marker or text');
            }

            if ($hasMarker && (! is_string($note['marker']) || mb_trim($note['marker']) === '')) {
                $this->add($this->join($notePath, 'marker'), 'must be a non-empty string');
            }

            if ($hasText) {
                $this->validateDisplayString($note['text'], $this->join($notePath, 'text'));
            }

            if (array_key_exists('style', $note)) {
                $this->validateStyle($note['style'], $this->join($notePath, 'style'));
            }
        }

        return $noteIds;
    }

    /**
     * @param  array<string, true>  $noteIds
     * @param  array<string, array{type: string, choices?: array<string, true>}>  $contexts
     */
    private function validateBlocks(mixed $blocks, string $path, array $noteIds, array $contexts): void
    {
        if (! is_array($blocks) || ! array_is_list($blocks)) {
            $this->add($path, 'must be a list');

            return;
        }

        if ($blocks === []) {
            $this->add($path, 'must contain at least one block');

            return;
        }

        $blockIds = [];

        foreach ($blocks as $index => $block) {
            $blockPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($block)) {
                $this->add($blockPath, 'must be an object');

                continue;
            }

            if (array_key_exists('id', $block)) {
                $id = $this->validateId($block['id'], $this->join($blockPath, 'id'));

                if ($id !== null) {
                    if (isset($blockIds[$id])) {
                        $this->add($this->join($blockPath, 'id'), sprintf('duplicates "%s"', $id));
                    } else {
                        $blockIds[$id] = true;
                    }
                }
            }

            if (! array_key_exists('kind', $block)) {
                $this->add($this->join($blockPath, 'kind'), 'is required');

                continue;
            }

            if ($block['kind'] === 'modifier_list') {
                $this->validateModifierList($block, $blockPath, $noteIds, $contexts);
            } elseif ($block['kind'] === 'grid') {
                $this->validateGrid($block, $blockPath, $noteIds, $contexts);
            } else {
                $this->add($this->join($blockPath, 'kind'), 'must be "modifier_list" or "grid"');
            }
        }
    }

    /**
     * @param  array<mixed>  $block
     * @param  array<string, true>  $noteIds
     * @param  array<string, array{type: string, choices?: array<string, true>}>  $contexts
     */
    private function validateModifierList(array $block, string $path, array $noteIds, array $contexts): void
    {
        if (! $this->checkShape($block, ['id', 'kind', 'title', 'columns', 'entries'], [], $path)) {
            return;
        }

        $this->validateDisplayString($block['title'], $this->join($path, 'title'));
        $this->validateModifierColumns($block['columns'], $this->join($path, 'columns'));

        if (! is_array($block['entries']) || ! array_is_list($block['entries'])) {
            $this->add($this->join($path, 'entries'), 'must be a list');

            return;
        }

        if ($block['entries'] === []) {
            $this->add($this->join($path, 'entries'), 'must contain at least one entry');
        }

        $entryIds = [];

        foreach ($block['entries'] as $index => $entry) {
            $entryPath = $this->join($this->join($path, 'entries'), sprintf('[%d]', $index));

            if (! is_array($entry)) {
                $this->add($entryPath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($entry, ['id', 'label', 'value'], ['refs', 'style', 'picker'], $entryPath)) {
                continue;
            }

            $id = $this->validateId($entry['id'], $this->join($entryPath, 'id'));

            if ($id !== null) {
                if (isset($entryIds[$id])) {
                    $this->add($this->join($entryPath, 'id'), sprintf('duplicates "%s"', $id));
                } else {
                    $entryIds[$id] = true;
                }
            }

            $this->validateDisplayString($entry['label'], $this->join($entryPath, 'label'));
            $this->validateScalar($entry['value'], $this->join($entryPath, 'value'), false);

            if (array_key_exists('refs', $entry)) {
                $this->validateRefs($entry['refs'], $this->join($entryPath, 'refs'), $noteIds);
            }

            if (array_key_exists('style', $entry)) {
                $this->validateStyle($entry['style'], $this->join($entryPath, 'style'));
            }

            if (array_key_exists('picker', $entry)) {
                $this->validatePicker($entry['picker'], $this->join($entryPath, 'picker'), $contexts, false, null, null);
            }
        }
    }

    private function validateModifierColumns(mixed $columns, string $path): void
    {
        if (! is_array($columns) || ! array_is_list($columns)) {
            $this->add($path, 'must be a list');

            return;
        }

        if (count($columns) !== 2) {
            $this->add($path, 'must contain exactly two columns');
        }

        $fields = [];

        foreach ($columns as $index => $column) {
            $columnPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($column)) {
                $this->add($columnPath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($column, ['field', 'label'], [], $columnPath)) {
                continue;
            }

            $field = $column['field'];

            if ($field !== 'label' && $field !== 'value') {
                $this->add($this->join($columnPath, 'field'), 'must be "label" or "value"');
            } elseif (isset($fields[$field])) {
                $this->add($this->join($columnPath, 'field'), sprintf('duplicates "%s"', $field));
            } else {
                $fields[$field] = true;
            }

            $this->validateDisplayString($column['label'], $this->join($columnPath, 'label'));
        }

        if (! isset($fields['label']) || ! isset($fields['value'])) {
            $this->add($path, 'must define both label and value fields');
        }
    }

    /**
     * @param  array<mixed>  $block
     * @param  array<string, true>  $noteIds
     * @param  array<string, array{type: string, choices?: array<string, true>}>  $contexts
     */
    private function validateGrid(array $block, string $path, array $noteIds, array $contexts): void
    {
        if (! $this->checkShape($block, ['id', 'kind', 'title', 'columns', 'header', 'rows'], [], $path)) {
            return;
        }

        $this->validateDisplayString($block['title'], $this->join($path, 'title'));

        $columnsPath = $this->join($path, 'columns');

        if (! is_array($block['columns']) || ! array_is_list($block['columns']) || $block['columns'] === []) {
            $this->add($columnsPath, 'must be a non-empty list of column ids');

            return;
        }

        $columnIndex = [];

        foreach ($block['columns'] as $index => $column) {
            $id = $this->validateId($column, $this->join($columnsPath, sprintf('[%d]', $index)));

            if ($id === null) {
                continue;
            }

            if (isset($columnIndex[$id])) {
                $this->add($this->join($columnsPath, sprintf('[%d]', $index)), sprintf('duplicates "%s"', $id));

                continue;
            }

            $columnIndex[$id] = $index;
        }

        $this->validateGridHeader($block['header'], $this->join($path, 'header'), $columnIndex, count($block['columns']), $noteIds);
        $this->validateGridRows($block['rows'], $this->join($path, 'rows'), $columnIndex, $noteIds, $contexts);
    }

    /**
     * @param  array<string, int>  $columnIndex
     * @param  array<string, true>  $noteIds
     */
    private function validateGridHeader(
        mixed $header,
        string $path,
        array $columnIndex,
        int $columnCount,
        array $noteIds,
    ): void {
        if (! is_array($header) || ! array_is_list($header)) {
            $this->add($path, 'must be a list');

            return;
        }

        $headerIds = [];

        foreach ($header as $index => $row) {
            $rowPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($row)) {
                $this->add($rowPath, 'must be an object');

                continue;
            }

            if (array_key_exists('id', $row)) {
                $id = $this->validateId($row['id'], $this->join($rowPath, 'id'));

                if ($id !== null) {
                    if (isset($headerIds[$id])) {
                        $this->add($this->join($rowPath, 'id'), sprintf('duplicates "%s"', $id));
                    } else {
                        $headerIds[$id] = true;
                    }
                }
            }

            if (! $this->checkShape($row, ['label', 'cells'], ['id'], $rowPath)) {
                continue;
            }

            $this->validateScalar($row['label'], $this->join($rowPath, 'label'), true);
            $cellsPath = $this->join($rowPath, 'cells');

            if (! is_array($row['cells']) || ! array_is_list($row['cells'])) {
                $this->add($cellsPath, 'must be a list');

                continue;
            }

            $seenColumns = [];
            $occupied = [];
            $lastIndex = -1;

            foreach ($row['cells'] as $cellIndex => $cell) {
                $cellPath = $this->join($cellsPath, sprintf('[%d]', $cellIndex));

                if (! is_array($cell)) {
                    $this->add($cellPath, 'must be an object');

                    continue;
                }

                if (! $this->checkShape($cell, ['col', 'value'], ['span', 'style', 'refs'], $cellPath)) {
                    continue;
                }

                if (! is_string($cell['col']) || ! isset($columnIndex[$cell['col']])) {
                    $this->add(
                        $this->join($cellPath, 'col'),
                        sprintf('references unknown column "%s"', is_scalar($cell['col']) ? (string) $cell['col'] : ''),
                    );

                    continue;
                }

                $col = $cell['col'];
                $position = $columnIndex[$col];

                if (isset($seenColumns[$col])) {
                    $this->add($this->join($cellPath, 'col'), sprintf('repeats column "%s"', $col));
                } else {
                    $seenColumns[$col] = true;
                }

                if ($position < $lastIndex) {
                    $this->add($this->join($cellPath, 'col'), 'must be ordered by column');
                }

                $lastIndex = $position;
                $span = 1;

                if (array_key_exists('span', $cell)) {
                    if (! is_int($cell['span']) || $cell['span'] < 1) {
                        $this->add($this->join($cellPath, 'span'), 'must be a positive integer');
                    } else {
                        $span = $cell['span'];
                    }
                }

                if ($position + $span > $columnCount) {
                    $this->add($this->join($cellPath, 'span'), 'exceeds the column count');
                } else {
                    $overlaps = false;

                    for ($slot = $position; $slot < $position + $span; $slot++) {
                        if (isset($occupied[$slot])) {
                            $overlaps = true;
                        }

                        $occupied[$slot] = true;
                    }

                    if ($overlaps) {
                        $this->add($this->join($cellPath, 'span'), 'overlaps another header cell');
                    }
                }

                $this->validateScalar($cell['value'], $this->join($cellPath, 'value'), true);

                if (array_key_exists('style', $cell)) {
                    $this->validateStyle($cell['style'], $this->join($cellPath, 'style'));
                }

                if (array_key_exists('refs', $cell)) {
                    $this->validateRefs($cell['refs'], $this->join($cellPath, 'refs'), $noteIds);
                }
            }
        }
    }

    /**
     * @param  array<string, int>  $columnIndex
     * @param  array<string, true>  $noteIds
     * @param  array<string, array{type: string, choices?: array<string, true>}>  $contexts
     */
    private function validateGridRows(
        mixed $rows,
        string $path,
        array $columnIndex,
        array $noteIds,
        array $contexts,
    ): void {
        $columnCount = count($columnIndex);
        if (! is_array($rows) || ! array_is_list($rows)) {
            $this->add($path, 'must be a list');

            return;
        }

        $rowIds = [];

        foreach ($rows as $index => $row) {
            $rowPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($row)) {
                $this->add($rowPath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($row, ['id', 'label', 'cells'], ['refs', 'style', 'picker'], $rowPath)) {
                continue;
            }

            $id = $this->validateId($row['id'], $this->join($rowPath, 'id'));

            if ($id !== null) {
                if (isset($rowIds[$id])) {
                    $this->add($this->join($rowPath, 'id'), sprintf('duplicates "%s"', $id));
                } else {
                    $rowIds[$id] = true;
                }
            }

            $this->validateScalar($row['label'], $this->join($rowPath, 'label'), false);

            if (array_key_exists('refs', $row)) {
                $this->validateRefs($row['refs'], $this->join($rowPath, 'refs'), $noteIds);
            }

            if (array_key_exists('style', $row)) {
                $this->validateStyle($row['style'], $this->join($rowPath, 'style'));
            }

            $cellsPath = $this->join($rowPath, 'cells');

            if (! is_array($row['cells']) || ! array_is_list($row['cells'])) {
                $this->add($cellsPath, 'must be a list');

                continue;
            }

            if (count($row['cells']) !== $columnCount) {
                $this->add($cellsPath, sprintf('must match the %d columns', $columnCount));
            }

            foreach ($row['cells'] as $cellIndex => $cell) {
                $cellPath = $this->join($cellsPath, sprintf('[%d]', $cellIndex));

                if (is_array($cell)) {
                    if (array_key_exists('parts', $cell)) {
                        if ($this->checkShape($cell, ['parts'], [], $cellPath)) {
                            $this->validateCellParts($cell['parts'], $this->join($cellPath, 'parts'), $noteIds);
                        }

                        continue;
                    }

                    if (! $this->checkShape($cell, ['value'], ['style', 'refs'], $cellPath)) {
                        continue;
                    }

                    $this->validateScalar($cell['value'], $this->join($cellPath, 'value'), true);

                    if (array_key_exists('style', $cell)) {
                        $this->validateStyle($cell['style'], $this->join($cellPath, 'style'));
                    }

                    if (array_key_exists('refs', $cell)) {
                        $this->validateRefs($cell['refs'], $this->join($cellPath, 'refs'), $noteIds);
                    }

                    continue;
                }

                $this->validateScalar($cell, $cellPath, true);
            }

            if (array_key_exists('picker', $row)) {
                $this->validatePicker(
                    $row['picker'],
                    $this->join($rowPath, 'picker'),
                    $contexts,
                    true,
                    $columnIndex,
                    $row['cells'],
                );
            }
        }
    }

    /**
     * @param  array<string, true>  $noteIds
     */
    private function validateCellParts(mixed $parts, string $path, array $noteIds): void
    {
        if (! is_array($parts) || ! array_is_list($parts)) {
            $this->add($path, 'must be a list');

            return;
        }

        if ($parts === []) {
            $this->add($path, 'must contain at least one part');

            return;
        }

        $keys = [];

        foreach ($parts as $index => $part) {
            $partPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_array($part)) {
                $this->add($partPath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($part, ['key', 'value'], ['style', 'refs'], $partPath)) {
                continue;
            }

            $key = $this->validateId($part['key'], $this->join($partPath, 'key'));

            if ($key !== null) {
                if (isset($keys[$key])) {
                    $this->add($this->join($partPath, 'key'), sprintf('duplicates "%s"', $key));
                } else {
                    $keys[$key] = true;
                }
            }

            $this->validateScalar($part['value'], $this->join($partPath, 'value'), true);

            if (array_key_exists('style', $part)) {
                $this->validateStyle($part['style'], $this->join($partPath, 'style'));
            }

            if (array_key_exists('refs', $part)) {
                $this->validateRefs($part['refs'], $this->join($partPath, 'refs'), $noteIds);
            }
        }
    }

    /**
     * @param  array<string, array{type: string, choices?: array<string, true>}>  $contexts
     * @param  array<string, int>|null  $columnIndex
     * @param  array<mixed>|null  $cells
     */
    private function validatePicker(
        mixed $picker,
        string $path,
        array $contexts,
        bool $gridRow,
        ?array $columnIndex,
        ?array $cells,
    ): void {
        if (! is_array($picker)) {
            $this->add($path, 'must be an object');

            return;
        }

        if (! array_key_exists('type', $picker)) {
            $this->add($this->join($path, 'type'), 'is required');

            return;
        }

        $type = $picker['type'];

        if (! in_array($type, ['fixed', 'choice', 'quantity', 'context_lookup'], true)) {
            $this->add($this->join($path, 'type'), 'must be one of: fixed, choice, quantity, context_lookup');

            return;
        }

        if ($type === 'fixed') {
            if (! $this->checkShape($picker, ['type', 'value'], [], $path)) {
                return;
            }

            if (! is_int($picker['value'])) {
                $this->add($this->join($path, 'value'), 'must be an integer');
            }

            return;
        }

        if ($type === 'choice') {
            $this->validatePickerChoiceOptions($picker, $path);

            return;
        }

        if ($type === 'quantity') {
            if (! $this->checkShape($picker, ['type', 'per_unit'], [], $path)) {
                return;
            }

            if (! is_int($picker['per_unit'])) {
                $this->add($this->join($path, 'per_unit'), 'must be an integer');
            }

            return;
        }

        $required = $gridRow ? ['type', 'context'] : ['type', 'context', 'values'];

        if (! $this->checkShape($picker, $required, [], $path)) {
            return;
        }

        $contextId = $picker['context'];

        if (! is_string($contextId) || ! isset($contexts[$contextId])) {
            $this->add(
                $this->join($path, 'context'),
                sprintf('references unknown context "%s"', is_string($contextId) ? $contextId : ''),
            );

            return;
        }

        $context = $contexts[$contextId];

        if ($context['type'] !== 'choice') {
            $this->add($this->join($path, 'context'), 'must reference a choice context');

            return;
        }

        $choices = $context['choices'] ?? [];

        if ($gridRow) {
            $this->validateGridRowLookup($choices, $path, $columnIndex ?? [], $cells ?? []);

            return;
        }

        $this->validateContextLookupValues($picker['values'], $this->join($path, 'values'), $choices);
    }

    /**
     * @param  array<mixed>  $picker
     */
    private function validatePickerChoiceOptions(array $picker, string $path): void
    {
        if (! $this->checkShape($picker, ['type', 'options'], [], $path)) {
            return;
        }

        $optionsPath = $this->join($path, 'options');
        $options = $picker['options'];

        if (! is_array($options) || ! array_is_list($options)) {
            $this->add($optionsPath, 'must be a list');

            return;
        }

        if ($options === []) {
            $this->add($optionsPath, 'must contain at least one option');

            return;
        }

        $optionIds = [];

        foreach ($options as $index => $option) {
            $optionPath = $this->join($optionsPath, sprintf('[%d]', $index));

            if (! is_array($option)) {
                $this->add($optionPath, 'must be an object');

                continue;
            }

            if (! $this->checkShape($option, ['id', 'label', 'value'], [], $optionPath)) {
                continue;
            }

            $id = $this->validateId($option['id'], $this->join($optionPath, 'id'));

            if ($id !== null) {
                if (isset($optionIds[$id])) {
                    $this->add($this->join($optionPath, 'id'), sprintf('duplicates "%s"', $id));
                } else {
                    $optionIds[$id] = true;
                }
            }

            $this->validateDisplayString($option['label'], $this->join($optionPath, 'label'));

            if (! is_int($option['value'])) {
                $this->add($this->join($optionPath, 'value'), 'must be an integer');
            }
        }
    }

    /**
     * @param  array<string, true>  $choices
     * @param  array<string, int>  $columnIndex
     * @param  array<mixed>  $cells
     */
    private function validateGridRowLookup(array $choices, string $path, array $columnIndex, array $cells): void
    {
        foreach (array_keys($choices) as $choice) {
            $index = $columnIndex[$choice] ?? null;
            $cell = $index !== null ? ($cells[$index] ?? null) : null;
            $value = null;

            if (is_array($cell)) {
                if (! array_key_exists('parts', $cell)) {
                    $value = $cell['value'] ?? null;
                }
            } else {
                $value = $cell;
            }

            if (! is_int($value)) {
                $this->add($path, sprintf('context choice "%s" has no integer grid cell', $choice));
            }
        }
    }

    /**
     * @param  array<string, true>  $choices
     */
    private function validateContextLookupValues(mixed $values, string $path, array $choices): void
    {
        if (! is_array($values) || array_is_list($values)) {
            $this->add($path, 'must map each choice value to an integer');

            return;
        }

        $seen = [];

        foreach ($values as $key => $value) {
            $keyPath = $this->join($path, (string) $key);

            if (! is_string($key) || ! isset($choices[$key])) {
                $this->add($keyPath, 'does not match a choice value');

                continue;
            }

            $seen[$key] = true;

            if (! is_int($value)) {
                $this->add($keyPath, 'must be an integer');
            }
        }

        foreach (array_keys($choices) as $choice) {
            if (! isset($seen[$choice])) {
                $this->add($path, sprintf('is missing choice value "%s"', $choice));
            }
        }
    }

    /**
     * @param  array<string, true>  $noteIds
     */
    private function validateRefs(mixed $refs, string $path, array $noteIds): void
    {
        if (! is_array($refs) || ! array_is_list($refs)) {
            $this->add($path, 'must be a list of note ids');

            return;
        }

        $seen = [];

        foreach ($refs as $index => $ref) {
            $refPath = $this->join($path, sprintf('[%d]', $index));

            if (! is_string($ref) || preg_match(self::ID_PATTERN, $ref) !== 1) {
                $this->add($refPath, 'must be a note id');

                continue;
            }

            if (isset($seen[$ref])) {
                $this->add($refPath, sprintf('duplicates "%s"', $ref));
            } else {
                $seen[$ref] = true;
            }

            if (! isset($noteIds[$ref])) {
                $this->add($refPath, sprintf('references unknown note "%s"', $ref));
            }
        }
    }

    private function validateStyle(mixed $style, string $path): void
    {
        if (! is_string($style) || ! in_array($style, self::STYLES, true)) {
            $this->add($path, 'must be one of: '.implode(', ', self::STYLES));
        }
    }

    private function validateScalar(mixed $value, string $path, bool $allowEmptyString): void
    {
        if (is_int($value) || (is_float($value) && is_finite($value))) {
            return;
        }

        if (is_string($value)) {
            if (! $allowEmptyString && mb_trim($value) === '') {
                $this->add($path, 'must be a non-empty string or number');

                return;
            }

            $this->validateRuleTokens($value, $path);

            return;
        }

        $this->add($path, $allowEmptyString ? 'must be a string or number' : 'must be a non-empty string or number');
    }

    private function validateDisplayString(mixed $value, string $path): void
    {
        if (! is_string($value) || mb_trim($value) === '') {
            $this->add($path, 'must be a non-empty string');

            return;
        }

        $this->validateRuleTokens($value, $path);
    }

    private function validateId(mixed $value, string $path): ?string
    {
        if (! is_string($value) || preg_match(self::ID_PATTERN, $value) !== 1) {
            $this->add($path, 'must be a kebab-case id');

            return null;
        }

        return $value;
    }

    private function validateRuleTokens(string $text, string $path): void
    {
        preg_match_all('/\{\{([A-Z]):([^}]+)\}\}/', $text, $matches, PREG_SET_ORDER);

        $remaining = $text;

        foreach ($matches as $match) {
            $token = $match[0];
            $prefix = $match[1];
            $key = $match[2];
            $remaining = str_replace($token, '', $remaining);

            if ($prefix === 'L') {
                $this->validateRuleLinkToken($key, $path);

                continue;
            }

            if ($prefix === 'A') {
                if (mb_trim($key) === '') {
                    $this->add($path, 'contains a malformed rule token');
                }

                continue;
            }

            $this->add($path, sprintf('contains an unsupported token prefix "{{%s:...}}"', $prefix));
        }

        if (str_contains($remaining, '{{') || str_contains($remaining, '}}')) {
            $this->add($path, 'contains a malformed rule token');
        }
    }

    private function validateRuleLinkToken(string $key, string $path): void
    {
        $hashPosition = mb_strpos($key, '#');

        if ($hashPosition !== false) {
            $label = mb_substr($key, $hashPosition + 1);
            $key = mb_substr($key, 0, $hashPosition);

            if (mb_trim($label) === '') {
                $this->add($path, 'contains a malformed rule token');

                return;
            }
        }

        $numberPart = $key;

        if (str_contains($key, ':')) {
            [$slug, $numberPart] = explode(':', $key, 2);

            if (preg_match(self::ID_PATTERN, $slug) !== 1) {
                $this->add($path, 'contains a malformed rule token');

                return;
            }
        }

        if (preg_match('/^[A-Za-z0-9][A-Za-z0-9._]*(?:-[A-Za-z0-9][A-Za-z0-9._]*)?$/', $numberPart) !== 1) {
            $this->add($path, 'contains a malformed rule token');
        }
    }

    /**
     * @param  array<mixed>  $value
     * @param  list<string>  $required
     * @param  list<string>  $optional
     */
    private function checkShape(array $value, array $required, array $optional, string $path): bool
    {
        $valid = true;

        foreach ($required as $key) {
            if (! array_key_exists($key, $value)) {
                $this->add($this->join($path, $key), 'is required');
                $valid = false;
            }
        }

        $allowed = [...$required, ...$optional];

        foreach (array_keys($value) as $key) {
            if (! in_array($key, $allowed, true)) {
                $this->add($this->join($path, (string) $key), 'is not a recognized key');
            }
        }

        return $valid;
    }

    private function add(string $path, string $message): void
    {
        $this->errors[] = $path === '' ? $message : $path.' '.$message;
    }

    private function join(string $path, string $segment): string
    {
        if ($path === '') {
            return $segment;
        }

        return str_starts_with($segment, '[') ? $path.$segment : $path.'.'.$segment;
    }
}
