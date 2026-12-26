<?php

declare(strict_types=1);

namespace App\Services;

use DomainException;
use JsonException;

/**
 * Compiles a lean Formation roster from a roster manifest and its raw counter archive.
 *
 * Roster unit/independent `supportType` is present only for AV units (`hasAv: true`), where it is
 * one of `red`, `limited`, or `standOff`; non-AV units omit the key.
 *
 * @phpstan-type SupportType 'red'|'limited'|'standOff'
 * @phpstan-type RosterUnit array{id: string, name: string, steps: int, hasAv: bool, supportOnly: bool, static: bool, supportType?: SupportType}
 * @phpstan-type RosterFormation array{id: string, name: string, color: string, intrinsicArtillery: int, units: list<RosterUnit>}
 * @phpstan-type RosterSide array{id: string, name: string, formations: list<RosterFormation>, independents: list<RosterUnit>}
 * @phpstan-type Roster array{id: string, name: string, sides: list<RosterSide>}
 * @phpstan-type ManifestFormation array{id: string, name: string, color: string}
 * @phpstan-type ManifestSide array{id: string, name: string, formations: list<ManifestFormation>}
 * @phpstan-type Manifest array{id: string, name: string, counterArchive: string, sides: list<ManifestSide>}
 * @phpstan-type RawAv array{value: int, type: string}
 * @phpstan-type UnitSide array{steps: int, av: RawAv|null, supportLabeled: bool, static: bool}
 * @phpstan-type ParsedUnit array{sideId: string, formationId: string|null, unit: RosterUnit}
 */
final readonly class FormationRosterCompiler
{
    private const string HEX_COLOR_PATTERN = '/^#[0-9a-fA-F]{6}$/';

    /** @var list<string> */
    private const array COUNTER_KINDS = ['unit', 'hq', 'combat-trains'];

    /**
     * @return list<Roster>
     */
    public function compilePath(string $manifestPath): array
    {
        $manifestData = $this->readJsonObject($manifestPath, 'formation roster manifest');
        $manifest = $this->parseManifest($manifestData, $manifestPath);

        $archivePath = dirname($manifestPath).DIRECTORY_SEPARATOR.$manifest['counterArchive'];
        $archiveData = $this->readJsonObject($archivePath, 'counter archive');
        $archive = $this->parseArchive($archiveData, $archivePath, $manifest);

        return $this->buildRoster($manifest, $archive['units'], $archive['hqArtillery']);
    }

    /**
     * @param  list<Roster>  $rosters
     */
    public function encode(array $rosters): string
    {
        return json_encode(
            $rosters,
            JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE,
        )."\n";
    }

    /**
     * @return array<string, mixed>
     */
    private function readJsonObject(string $path, string $subject): array
    {
        if (! is_file($path)) {
            throw new DomainException(sprintf('%s not found: %s', ucfirst($subject), $path));
        }

        try {
            $decoded = json_decode(
                (string) file_get_contents($path),
                true,
                512,
                JSON_THROW_ON_ERROR,
            );
        } catch (JsonException $jsonException) {
            throw new DomainException(
                sprintf('Could not parse %s %s: %s', $subject, $path, $jsonException->getMessage()),
                0,
                $jsonException,
            );
        }

        if (! $this->isMapping($decoded)) {
            throw new DomainException(sprintf('Invalid %s %s: must be a JSON object.', $subject, $path));
        }

        return $decoded;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return Manifest
     */
    private function parseManifest(array $data, string $path): array
    {
        $context = sprintf('Invalid formation roster manifest %s', $path);
        $id = $this->requireNonEmptyString($data, 'id', $context);
        $name = $this->requireNonEmptyString($data, 'name', $context);
        $counterArchive = $this->requireNonEmptyString($data, 'counterArchive', $context);

        $rawSides = $data['sides'] ?? null;

        if (! $this->isList($rawSides)) {
            throw new DomainException(sprintf('%s: sides must be an array.', $context));
        }

        if ($rawSides === []) {
            throw new DomainException(sprintf('%s: sides must be a non-empty array.', $context));
        }

        /** @var list<ManifestSide> $sides */
        $sides = [];
        /** @var array<string, true> $seenSideIds */
        $seenSideIds = [];
        /** @var array<string, true> $seenFormationIds */
        $seenFormationIds = [];

        foreach ($rawSides as $rawSide) {
            if (! $this->isMapping($rawSide)) {
                throw new DomainException(sprintf('%s: each side must be an object.', $context));
            }

            $sideId = $this->requireNonEmptyString($rawSide, 'id', sprintf('%s side', $context));
            $sideName = $this->requireNonEmptyString(
                $rawSide,
                'name',
                sprintf('%s side "%s"', $context, $sideId),
            );

            if (isset($seenSideIds[$sideId])) {
                throw new DomainException(sprintf(
                    'Duplicate side id "%s" in formation roster manifest %s.',
                    $sideId,
                    $path,
                ));
            }

            $seenSideIds[$sideId] = true;

            $rawFormations = $rawSide['formations'] ?? null;

            if (! $this->isList($rawFormations)) {
                throw new DomainException(sprintf(
                    '%s side "%s": formations must be an array.',
                    $context,
                    $sideId,
                ));
            }

            /** @var list<ManifestFormation> $formations */
            $formations = [];

            foreach ($rawFormations as $rawFormation) {
                if (! $this->isMapping($rawFormation)) {
                    throw new DomainException(sprintf(
                        '%s side "%s": each formation must be an object.',
                        $context,
                        $sideId,
                    ));
                }

                $formationContext = sprintf('%s side "%s" formation', $context, $sideId);
                $formationId = $this->requireNonEmptyString($rawFormation, 'id', $formationContext);
                $formationName = $this->requireNonEmptyString(
                    $rawFormation,
                    'name',
                    sprintf('%s "%s"', $formationContext, $formationId),
                );
                $color = $rawFormation['color'] ?? null;

                if (! is_string($color) || preg_match(self::HEX_COLOR_PATTERN, $color) !== 1) {
                    throw new DomainException(sprintf(
                        '%s "%s": color must be a #rrggbb hex colour.',
                        $formationContext,
                        $formationId,
                    ));
                }

                if (isset($seenFormationIds[$formationId])) {
                    throw new DomainException(sprintf(
                        'Duplicate formation id "%s" in formation roster manifest %s.',
                        $formationId,
                        $path,
                    ));
                }

                $seenFormationIds[$formationId] = true;
                $formations[] = [
                    'id' => $formationId,
                    'name' => $formationName,
                    'color' => $color,
                ];
            }

            $sides[] = [
                'id' => $sideId,
                'name' => $sideName,
                'formations' => $formations,
            ];
        }

        return [
            'id' => $id,
            'name' => $name,
            'counterArchive' => $counterArchive,
            'sides' => $sides,
        ];
    }

    /**
     * @param  array<string, mixed>  $archive
     * @param  Manifest  $manifest
     * @return array{units: list<ParsedUnit>, hqArtillery: array<string, int>}
     */
    private function parseArchive(array $archive, string $archivePath, array $manifest): array
    {
        $context = sprintf('Invalid counter archive %s', $archivePath);
        $rosterId = $this->requireNonEmptyString($archive, 'rosterId', $context);

        if ($rosterId !== $manifest['id']) {
            throw new DomainException(sprintf(
                'Counter archive rosterId "%s" does not match manifest id "%s".',
                $rosterId,
                $manifest['id'],
            ));
        }

        /** @var array<string, true> $sideIds */
        $sideIds = [];
        /** @var array<string, string> $formationSides */
        $formationSides = [];

        foreach ($manifest['sides'] as $side) {
            $sideIds[$side['id']] = true;

            foreach ($side['formations'] as $formation) {
                $formationSides[$formation['id']] = $side['id'];
            }
        }

        $rawSources = $archive['sources'] ?? null;

        if (! $this->isList($rawSources)) {
            throw new DomainException(sprintf('%s: sources must be an array.', $context));
        }

        if ($rawSources === []) {
            throw new DomainException(sprintf('%s: sources must be a non-empty array.', $context));
        }

        /** @var array<string, true> $sourceIds */
        $sourceIds = [];

        foreach ($rawSources as $rawSource) {
            if (! $this->isMapping($rawSource)) {
                throw new DomainException(sprintf('%s: each source must be an object.', $context));
            }

            $sourceContext = sprintf('%s source', $context);
            $sourceId = $this->requireNonEmptyString($rawSource, 'id', $sourceContext);
            $sourceWithIdContext = sprintf('%s "%s"', $sourceContext, $sourceId);
            $this->requireNonEmptyString($rawSource, 'front', $sourceWithIdContext);
            $this->requireNonEmptyString($rawSource, 'back', $sourceWithIdContext);

            if (isset($sourceIds[$sourceId])) {
                throw new DomainException(sprintf(
                    'Duplicate source id "%s" in counter archive %s.',
                    $sourceId,
                    $archivePath,
                ));
            }

            $sourceIds[$sourceId] = true;
        }

        $rawCounters = $archive['counters'] ?? null;

        if (! $this->isList($rawCounters)) {
            throw new DomainException(sprintf('%s: counters must be an array.', $context));
        }

        /** @var list<ParsedUnit> $units */
        $units = [];
        /** @var array<string, int> $hqArtillery */
        $hqArtillery = [];
        /** @var array<string, true> $seenCounterIds */
        $seenCounterIds = [];

        foreach ($rawCounters as $index => $rawCounter) {
            if (! $this->isMapping($rawCounter)) {
                throw new DomainException(sprintf('%s counters[%d] must be an object.', $context, $index));
            }

            $id = $this->requireNonEmptyString(
                $rawCounter,
                'id',
                sprintf('%s counter #%d', $context, $index),
            );
            $counterContext = sprintf('Invalid counter "%s"', $id);

            if (isset($seenCounterIds[$id])) {
                throw new DomainException(sprintf(
                    'Duplicate counter id "%s" in counter archive %s.',
                    $id,
                    $archivePath,
                ));
            }

            $seenCounterIds[$id] = true;

            $kind = $rawCounter['kind'] ?? null;

            if (! is_string($kind) || ! in_array($kind, self::COUNTER_KINDS, true)) {
                throw new DomainException(sprintf(
                    '%s: unknown counter kind "%s" (expected one of %s).',
                    $counterContext,
                    is_string($kind) ? $kind : get_debug_type($kind),
                    implode(', ', self::COUNTER_KINDS),
                ));
            }

            $name = $this->requireNonEmptyString($rawCounter, 'name', $counterContext);
            $sheetId = $this->requireNonEmptyString($rawCounter, 'sheetId', $counterContext);

            if (! isset($sourceIds[$sheetId])) {
                throw new DomainException(sprintf(
                    '%s: references unknown source "%s".',
                    $counterContext,
                    $sheetId,
                ));
            }

            $sideId = $this->requireNonEmptyString($rawCounter, 'sideId', $counterContext);

            if (! isset($sideIds[$sideId])) {
                throw new DomainException(sprintf(
                    '%s: references unknown side "%s".',
                    $counterContext,
                    $sideId,
                ));
            }

            if (! array_key_exists('formationId', $rawCounter)) {
                throw new DomainException(sprintf(
                    '%s: formationId is required (null for independents).',
                    $counterContext,
                ));
            }

            $formationIdValue = $rawCounter['formationId'];

            if ($formationIdValue !== null && (! is_string($formationIdValue) || mb_trim($formationIdValue) === '')) {
                throw new DomainException(sprintf(
                    '%s: formationId must be null or a non-empty string.',
                    $counterContext,
                ));
            }

            $formationId = $formationIdValue;
            $frontRaw = $rawCounter['front'] ?? null;

            if (! $this->isMapping($frontRaw)) {
                throw new DomainException(sprintf('%s: front must be an object.', $counterContext));
            }

            if (! array_key_exists('back', $rawCounter)) {
                throw new DomainException(sprintf('%s: back must be an object or null.', $counterContext));
            }

            $backRaw = $rawCounter['back'];

            if ($backRaw !== null && ! $this->isMapping($backRaw)) {
                throw new DomainException(sprintf('%s: back must be an object or null.', $counterContext));
            }

            if ($kind === 'unit') {
                if ($formationId !== null) {
                    $this->assertFormationReference($formationId, $sideId, $formationSides, $counterContext);
                }

                $front = $this->parseUnitSide($frontRaw, $counterContext, 'front');
                $back = null;

                if ($backRaw !== null) {
                    $back = $this->parseUnitSide($backRaw, $counterContext, 'back');

                    if ($back['steps'] !== $front['steps']) {
                        throw new DomainException(sprintf(
                            '%s: back steps %d do not match front steps %d.',
                            $counterContext,
                            $back['steps'],
                            $front['steps'],
                        ));
                    }
                }

                $units[] = [
                    'sideId' => $sideId,
                    'formationId' => $formationId,
                    'unit' => $this->compileUnit($id, $name, $front, $back, $counterContext),
                ];

                continue;
            }

            if ($formationId === null) {
                throw new DomainException(sprintf(
                    '%s: must reference a formation.',
                    $counterContext,
                ));
            }

            $this->assertFormationReference($formationId, $sideId, $formationSides, $counterContext);

            if ($kind === 'hq') {
                if (isset($hqArtillery[$formationId])) {
                    throw new DomainException(sprintf(
                        'Duplicate HQ counter for formation "%s".',
                        $formationId,
                    ));
                }

                $rawArtillery = $frontRaw['intrinsicArtillery'] ?? null;

                if ($rawArtillery === null) {
                    $hqArtillery[$formationId] = 0;
                } elseif (is_int($rawArtillery) && $rawArtillery >= 0) {
                    $hqArtillery[$formationId] = $rawArtillery;
                } else {
                    throw new DomainException(sprintf(
                        '%s: front intrinsicArtillery must be a non-negative integer.',
                        $counterContext,
                    ));
                }
            }
        }

        return [
            'units' => $units,
            'hqArtillery' => $hqArtillery,
        ];
    }

    /**
     * @param  array<string, string>  $formationSides
     */
    private function assertFormationReference(
        string $formationId,
        string $sideId,
        array $formationSides,
        string $context,
    ): void {
        if (! isset($formationSides[$formationId])) {
            throw new DomainException(sprintf(
                '%s: references unknown formation "%s".',
                $context,
                $formationId,
            ));
        }

        $formationSideId = $formationSides[$formationId];

        if ($formationSideId !== $sideId) {
            throw new DomainException(sprintf(
                '%s: side "%s" does not match formation "%s" side "%s".',
                $context,
                $sideId,
                $formationId,
                $formationSideId,
            ));
        }
    }

    /**
     * @param  array<string, mixed>  $side
     * @return UnitSide
     */
    private function parseUnitSide(array $side, string $counterContext, string $sideName): array
    {
        $context = sprintf('%s %s', $counterContext, $sideName);
        $steps = $side['steps'] ?? null;

        if (! is_int($steps) || $steps < 0) {
            throw new DomainException(sprintf('%s: steps must be a non-negative integer.', $context));
        }

        if (! array_key_exists('av', $side)) {
            throw new DomainException(sprintf('%s: av is required (use null for no AV).', $context));
        }

        $avRaw = $side['av'];
        $av = null;

        if ($avRaw !== null) {
            if (! $this->isMapping($avRaw)) {
                throw new DomainException(sprintf('%s: av must be null or an object.', $context));
            }

            $value = $avRaw['value'] ?? null;

            if (! is_int($value) || $value < 0) {
                throw new DomainException(sprintf(
                    '%s: av.value must be a non-negative integer.',
                    $context,
                ));
            }

            $type = $avRaw['type'] ?? null;

            if (! is_string($type) || $type === '') {
                throw new DomainException(sprintf(
                    '%s: av.type must be a non-empty string.',
                    $context,
                ));
            }

            $av = ['value' => $value, 'type' => $type];
        }

        $supportLabeled = $side['supportLabeled'] ?? null;

        if (! is_bool($supportLabeled)) {
            throw new DomainException(sprintf('%s: supportLabeled must be a boolean.', $context));
        }

        if ($supportLabeled && $av === null) {
            throw new DomainException(sprintf('%s is Support-labelled but has no AV.', $context));
        }

        $static = $side['static'] ?? null;

        if (! is_bool($static)) {
            throw new DomainException(sprintf('%s: static must be a boolean.', $context));
        }

        return [
            'steps' => $steps,
            'av' => $av,
            'supportLabeled' => $supportLabeled,
            'static' => $static,
        ];
    }

    /**
     * @param  UnitSide  $front
     * @param  UnitSide|null  $back
     * @return RosterUnit
     */
    private function compileUnit(
        string $id,
        string $name,
        array $front,
        ?array $back,
        string $context,
    ): array {
        /** @var array<string, UnitSide> $sides */
        $sides = ['front' => $front];

        if ($back !== null) {
            $sides['back'] = $back;
        }

        $hasAv = false;
        $hasSupportLabeled = false;
        $hasRegularSide = false;
        $static = false;

        foreach ($sides as $side) {
            if ($side['av'] !== null) {
                $hasAv = true;
            }

            if ($side['supportLabeled']) {
                $hasSupportLabeled = true;
            } else {
                $hasRegularSide = true;
            }

            if ($side['static']) {
                $static = true;
            }
        }

        $supportOnly = $hasSupportLabeled && ! $hasRegularSide;
        $supportAv = $this->supportAvSource($front, $back);
        $supportType = $supportAv === null
            ? null
            : $this->normalizeSupportType($supportAv['type']);

        if ($hasAv && $supportType === null) {
            throw new DomainException(sprintf(
                '%s has AV but no valid Support type (got "%s").',
                $context,
                $supportAv['type'] ?? 'none',
            ));
        }

        foreach ($sides as $sideName => $side) {
            if ($side['av'] !== null && $this->normalizeSupportType($side['av']['type']) === null) {
                throw new DomainException(sprintf(
                    '%s %s has unknown AV type "%s".',
                    $context,
                    $sideName,
                    $side['av']['type'],
                ));
            }
        }

        $unit = [
            'id' => $id,
            'name' => $name,
            'steps' => $front['steps'],
            'hasAv' => $hasAv,
            'supportOnly' => $supportOnly,
            'static' => $static,
        ];

        if ($supportType === null) {
            return $unit;
        }

        return [...$unit, 'supportType' => $supportType];
    }

    /**
     * @param  UnitSide  $front
     * @param  UnitSide|null  $back
     * @return RawAv|null
     */
    private function supportAvSource(array $front, ?array $back): ?array
    {
        if ($front['supportLabeled'] && $front['av'] !== null) {
            return $front['av'];
        }

        if ($back !== null && $back['supportLabeled'] && $back['av'] !== null) {
            return $back['av'];
        }

        if ($front['av'] !== null) {
            return $front['av'];
        }

        return $back['av'] ?? null;
    }

    /**
     * @return SupportType|null
     */
    private function normalizeSupportType(string $rawType): ?string
    {
        return match ($rawType) {
            'red' => 'red',
            'limited', 'light' => 'limited',
            'standOff' => 'standOff',
            default => null,
        };
    }

    /**
     * @param  Manifest  $manifest
     * @param  list<ParsedUnit>  $units
     * @param  array<string, int>  $hqArtillery
     * @return list<Roster>
     */
    private function buildRoster(array $manifest, array $units, array $hqArtillery): array
    {
        /** @var array<string, list<RosterUnit>> $unitsByFormation */
        $unitsByFormation = [];
        /** @var array<string, list<RosterUnit>> $independentsBySide */
        $independentsBySide = [];

        foreach ($units as $parsedUnit) {
            if ($parsedUnit['formationId'] === null) {
                $independentsBySide[$parsedUnit['sideId']][] = $parsedUnit['unit'];
            } else {
                $unitsByFormation[$parsedUnit['formationId']][] = $parsedUnit['unit'];
            }
        }

        /** @var list<RosterSide> $rosterSides */
        $rosterSides = [];

        foreach ($manifest['sides'] as $side) {
            /** @var list<RosterFormation> $formations */
            $formations = [];

            foreach ($side['formations'] as $formation) {
                $formationId = $formation['id'];

                if (! isset($hqArtillery[$formationId])) {
                    throw new DomainException(sprintf(
                        'Formation "%s" is missing an HQ counter.',
                        $formationId,
                    ));
                }

                $formations[] = [
                    'id' => $formationId,
                    'name' => $formation['name'],
                    'color' => $formation['color'],
                    'intrinsicArtillery' => $hqArtillery[$formationId],
                    'units' => $unitsByFormation[$formationId] ?? [],
                ];
            }

            $rosterSides[] = [
                'id' => $side['id'],
                'name' => $side['name'],
                'formations' => $formations,
                'independents' => $independentsBySide[$side['id']] ?? [],
            ];
        }

        return [[
            'id' => $manifest['id'],
            'name' => $manifest['name'],
            'sides' => $rosterSides,
        ]];
    }

    /**
     * @param  array<string, mixed>  $record
     */
    private function requireNonEmptyString(array $record, string $key, string $context): string
    {
        $value = $record[$key] ?? null;

        if (! is_string($value) || mb_trim($value) === '') {
            throw new DomainException(sprintf('%s: %s must be a non-empty string.', $context, $key));
        }

        return $value;
    }

    /**
     * @phpstan-assert-if-true array<string, mixed> $value
     */
    private function isMapping(mixed $value): bool
    {
        return is_array($value) && ($value === [] || ! array_is_list($value));
    }

    /**
     * @phpstan-assert-if-true list<mixed> $value
     */
    private function isList(mixed $value): bool
    {
        return is_array($value) && array_is_list($value);
    }
}
