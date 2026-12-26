<?php

declare(strict_types=1);

use App\Services\FormationRosterCompiler;

use function Pest\Laravel\artisan;

/**
 * @return array<string, mixed>
 */
function formationFixtureManifest(): array
{
    /** @var array<string, mixed> $manifest */
    $manifest = json_decode(
        (string) file_get_contents(base_path('tests/Fixtures/formations/roster_manifest.json')),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );

    return $manifest;
}

/**
 * @return array<string, mixed>
 */
function formationFixtureArchive(): array
{
    /** @var array<string, mixed> $archive */
    $archive = json_decode(
        (string) file_get_contents(base_path('tests/Fixtures/formations/counter_archive.json')),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );

    return $archive;
}

function removeFormationFixtureDirectory(string $dir): void
{
    foreach (['roster_manifest.json', 'counter_archive.json'] as $file) {
        $path = $dir.'/'.$file;

        if (is_file($path)) {
            unlink($path);
        }
    }

    if (is_dir($dir)) {
        rmdir($dir);
    }
}

function removeFormationDirectoryRecursively(string $dir): void
{
    if (! is_dir($dir)) {
        return;
    }

    /** @var list<string> $entries */
    $entries = scandir($dir) ?: [];

    foreach ($entries as $entry) {
        if ($entry === '.') {
            continue;
        }

        if ($entry === '..') {
            continue;
        }

        $path = $dir.'/'.$entry;

        if (is_dir($path)) {
            removeFormationDirectoryRecursively($path);
        } else {
            unlink($path);
        }
    }

    rmdir($dir);
}

/**
 * @return array<int, array<string, mixed>>
 */
function compileFormationFixtureJson(string $manifestJson, ?string $archiveJson): array
{
    $dir = sys_get_temp_dir().'/formation_fixture_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    $manifestPath = $dir.'/roster_manifest.json';
    file_put_contents($manifestPath, $manifestJson);

    if ($archiveJson !== null) {
        file_put_contents($dir.'/counter_archive.json', $archiveJson);
    }

    try {
        return (new FormationRosterCompiler())->compilePath($manifestPath);
    } finally {
        removeFormationFixtureDirectory($dir);
    }
}

/**
 * @param  array<string, mixed>  $manifest
 * @param  array<string, mixed>  $archive
 * @return array<int, array<string, mixed>>
 */
function compileFormationFixture(array $manifest, array $archive): array
{
    return compileFormationFixtureJson(
        json_encode($manifest, JSON_THROW_ON_ERROR),
        json_encode($archive, JSON_THROW_ON_ERROR),
    );
}

/**
 * @param  array<string, mixed>  $manifest
 * @param  array<string, mixed>  $archive
 */
function expectFormationFixtureFailure(array $manifest, array $archive, string $message): void
{
    expect(fn (): array => compileFormationFixture($manifest, $archive))
        ->toThrow(DomainException::class, $message);
}

/**
 * @param  array<string, mixed>  $archive
 */
function formationCounterIndex(array $archive, string $id): int
{
    /** @var list<array<string, mixed>> $counters */
    $counters = $archive['counters'];

    foreach ($counters as $index => $counter) {
        if (($counter['id'] ?? null) === $id) {
            return $index;
        }
    }

    throw new RuntimeException('Missing fixture counter '.$id);
}

/**
 * @param  array<string, mixed>  $archive
 * @return array<string, mixed>
 */
function formationArchiveWithoutCounter(array $archive, string $id): array
{
    $index = formationCounterIndex($archive, $id);
    /** @var list<array<string, mixed>> $counters */
    $counters = $archive['counters'];
    array_splice($counters, $index, 1);
    $archive['counters'] = $counters;

    return $archive;
}

test('compiles the checked-in fixture manifest and counter archive to the expected canonical roster', function (): void {
    $compiler = new FormationRosterCompiler();
    $compiled = $compiler->compilePath(base_path('tests/Fixtures/formations/roster_manifest.json'));

    $expectedJson = (string) file_get_contents(base_path('tests/Fixtures/formations/expected_roster.json'));
    $encoded = $compiler->encode($compiled);

    expect($encoded)->toBe($expectedJson)
        ->and(str_ends_with($encoded, "\n"))->toBeTrue()
        ->and(json_decode($encoded, true, 512, JSON_THROW_ON_ERROR))->toBe($compiled);
});

test('preserves manifest order for sides and formations and archive order for units and independents', function (): void {
    $roster = (new FormationRosterCompiler())->compilePath(base_path('tests/Fixtures/formations/roster_manifest.json'))[0];

    expect(array_keys($roster))->toBe(['id', 'name', 'sides'])
        ->and($roster['id'])->toBe('fixture')
        ->and($roster['name'])->toBe('Fixture Game')
        ->and(array_column($roster['sides'], 'id'))->toBe(['germans', 'allies']);

    $germans = $roster['sides'][0];
    $allies = $roster['sides'][1];

    expect(array_keys($germans))->toBe(['id', 'name', 'formations', 'independents'])
        ->and(array_keys($allies))->toBe(['id', 'name', 'formations', 'independents'])
        ->and(array_column($germans['formations'], 'id'))->toBe(['beta'])
        ->and(array_keys($germans['formations'][0]))->toBe(['id', 'name', 'color', 'intrinsicArtillery', 'units'])
        ->and(array_column($germans['formations'][0]['units'], 'id'))->toBe(['beta-light', 'beta-support-pref', 'beta-back-av'])
        ->and(array_column($germans['independents'], 'id'))->toBe(['ind-germans-static'])
        ->and(array_column($allies['formations'], 'id'))->toBe(['zulu', 'alpha', 'empty'])
        ->and(array_column($allies['formations'][0]['units'], 'id'))->toBe(['zulu-unit-b', 'zulu-unit-a'])
        ->and($allies['formations'][2]['units'])->toBe([])
        ->and(array_column($allies['independents'], 'id'))->toBe(['ind-allies-2', 'ind-allies-1']);

    $trackedIds = [];

    foreach ($roster['sides'] as $side) {
        foreach ($side['formations'] as $formation) {
            foreach ($formation['units'] as $unit) {
                $trackedIds[] = $unit['id'];
            }
        }

        foreach ($side['independents'] as $independent) {
            $trackedIds[] = $independent['id'];
        }
    }

    expect($trackedIds)->not->toContain('zulu-hq')
        ->and($trackedIds)->not->toContain('zulu-combat-trains')
        ->and($trackedIds)->not->toContain('beta-hq')
        ->and($trackedIds)->not->toContain('beta-combat-trains')
        ->and($trackedIds)->not->toContain('alpha-hq')
        ->and($trackedIds)->not->toContain('empty-hq')
        ->and($trackedIds)->not->toContain('empty-combat-trains');
});

test('derives steps, AV flags, Support types, static flags, and intrinsic artillery', function (): void {
    $roster = (new FormationRosterCompiler())->compilePath(base_path('tests/Fixtures/formations/roster_manifest.json'))[0];

    $unitsById = [];

    foreach ($roster['sides'] as $side) {
        foreach ($side['formations'] as $formation) {
            foreach ($formation['units'] as $unit) {
                $unitsById[$unit['id']] = $unit;
            }
        }

        foreach ($side['independents'] as $independent) {
            $unitsById[$independent['id']] = $independent;
        }
    }

    expect($unitsById['zulu-unit-b'])->toBe([
        'id' => 'zulu-unit-b',
        'name' => 'Zulu Second',
        'steps' => 2,
        'hasAv' => true,
        'supportOnly' => false,
        'static' => false,
        'supportType' => 'red',
    ])
        ->and(array_keys($unitsById['zulu-unit-b']))->toBe(['id', 'name', 'steps', 'hasAv', 'supportOnly', 'static', 'supportType'])
        ->and($unitsById['zulu-unit-a']['supportType'])->toBe('limited')
        ->and($unitsById['beta-light'])->toMatchArray([
            'steps' => 2,
            'hasAv' => true,
            'supportOnly' => false,
            'static' => false,
            'supportType' => 'limited',
        ])
        ->and($unitsById['beta-support-pref'])->toMatchArray([
            'steps' => 3,
            'hasAv' => true,
            'supportOnly' => false,
            'static' => false,
            'supportType' => 'standOff',
        ])
        ->and($unitsById['beta-back-av'])->toMatchArray([
            'steps' => 1,
            'hasAv' => true,
            'supportOnly' => false,
            'static' => true,
            'supportType' => 'standOff',
        ])
        ->and($unitsById['alpha-support-only'])->toMatchArray([
            'steps' => 1,
            'hasAv' => true,
            'supportOnly' => true,
            'static' => false,
            'supportType' => 'limited',
        ])
        ->and($unitsById['alpha-both-support'])->toMatchArray([
            'hasAv' => true,
            'supportOnly' => true,
            'supportType' => 'red',
        ])
        ->and($unitsById['alpha-support-null-av'])->toMatchArray([
            'hasAv' => true,
            'supportOnly' => false,
            'supportType' => 'red',
        ])
        ->and($unitsById['alpha-non-av'])->toBe([
            'id' => 'alpha-non-av',
            'name' => 'Alpha Non-AV',
            'steps' => 4,
            'hasAv' => false,
            'supportOnly' => false,
            'static' => false,
        ])
        ->and($unitsById['alpha-non-av'])->not->toHaveKey('supportType')
        ->and($unitsById['ind-allies-1'])->not->toHaveKey('supportType')
        ->and($unitsById['ind-allies-2'])->toMatchArray([
            'steps' => 3,
            'hasAv' => true,
            'supportType' => 'red',
        ])
        ->and($unitsById['ind-germans-static'])->toMatchArray([
            'steps' => 3,
            'hasAv' => false,
            'supportOnly' => false,
            'static' => true,
        ])
        ->and($unitsById['ind-germans-static'])->not->toHaveKey('supportType');

    $germans = $roster['sides'][0];
    $allies = $roster['sides'][1];

    expect($germans['formations'][0]['name'])->toBe('Beta Brigade')
        ->and($germans['formations'][0]['color'])->toBe('#af6947')
        ->and($germans['formations'][0]['intrinsicArtillery'])->toBe(0)
        ->and($allies['formations'][0]['name'])->toBe('Zulu Division')
        ->and($allies['formations'][0]['color'])->toBe('#234dab')
        ->and($allies['formations'][0]['intrinsicArtillery'])->toBe(3)
        ->and($allies['formations'][1]['name'])->toBe('Alpha Group')
        ->and($allies['formations'][1]['color'])->toBe('#f13330')
        ->and($allies['formations'][1]['intrinsicArtillery'])->toBe(0)
        ->and($allies['formations'][2]['name'])->toBe('Empty Group')
        ->and($allies['formations'][2]['color'])->toBe('#6bbb96')
        ->and($allies['formations'][2]['intrinsicArtillery'])->toBe(4);
});

test('formations:compile defaults to the Arracourt manifest and output paths relative to the backend root', function (): void {
    $originalBasePath = base_path();
    $fixtureManifestPath = base_path('tests/Fixtures/formations/roster_manifest.json');
    $compiler = new FormationRosterCompiler();
    $expected = $compiler->encode($compiler->compilePath($fixtureManifestPath));

    $tempBase = sys_get_temp_dir().'/formation_base_'.uniqid('', true);
    mkdir($tempBase.'/data/bcs/Counters', 0o755, true);

    $manifest = formationFixtureManifest();
    $manifest['counterArchive'] = 'arracourt_counters.json';
    file_put_contents(
        $tempBase.'/data/bcs/Counters/arracourt_roster_manifest.json',
        json_encode($manifest, JSON_THROW_ON_ERROR),
    );
    copy(
        base_path('tests/Fixtures/formations/counter_archive.json'),
        $tempBase.'/data/bcs/Counters/arracourt_counters.json',
    );

    try {
        app()->setBasePath($tempBase);

        artisan('formations:compile')
            ->assertSuccessful()
            ->expectsOutputToContain('Compiled Fixture Game (12 units, 4 formations)');

        $outputPath = $tempBase.'/data/bcs/arracourt_formations.json';

        expect(is_file($outputPath))->toBeTrue()
            ->and(file_get_contents($outputPath))->toBe($expected);
    } finally {
        app()->setBasePath($originalBasePath);
        removeFormationDirectoryRecursively($tempBase);
    }
});

test('formations:compile writes canonical JSON to a custom nested output and fails clearly on invalid input', function (): void {
    $dir = sys_get_temp_dir().'/formation_cmd_'.uniqid('', true);
    mkdir($dir, 0o755, true);
    $output = $dir.'/nested/out.json';
    $manifestPath = base_path('tests/Fixtures/formations/roster_manifest.json');
    $compiler = new FormationRosterCompiler();
    $expected = $compiler->encode($compiler->compilePath($manifestPath));

    try {
        artisan('formations:compile', ['manifest' => $manifestPath, '--output' => $output])
            ->assertSuccessful()
            ->expectsOutputToContain('Compiled Fixture Game (12 units, 4 formations)');

        expect(is_file($output))->toBeTrue()
            ->and(file_get_contents($output))->toBe($expected);

        $first = file_get_contents($output);

        artisan('formations:compile', ['manifest' => $manifestPath, '--output' => $output])
            ->assertSuccessful();

        expect(file_get_contents($output))->toBe($first);

        artisan('formations:compile', ['manifest' => $dir.'/missing.json', '--output' => $output])
            ->assertFailed()
            ->expectsOutputToContain('Formation roster manifest not found');
    } finally {
        removeFormationDirectoryRecursively($dir);
    }
});

test('rejects missing, unparseable, and malformed manifests', function (): void {
    $manifestJson = json_encode(formationFixtureManifest(), JSON_THROW_ON_ERROR);
    $missingManifest = sys_get_temp_dir().'/missing_formation_manifest_'.uniqid('', true).'.json';

    expect(fn (): array => (new FormationRosterCompiler())->compilePath($missingManifest))
        ->toThrow(DomainException::class, 'Formation roster manifest not found')
        ->and(fn (): array => compileFormationFixtureJson('{bad', $manifestJson))
        ->toThrow(DomainException::class, 'Could not parse formation roster manifest')
        ->and(fn (): array => compileFormationFixtureJson('[1, 2]', $manifestJson))
        ->toThrow(DomainException::class, 'must be a JSON object');

    $base = formationFixtureManifest();
    $archive = formationFixtureArchive();
    $cases = [];

    $withoutId = $base;
    unset($withoutId['id']);
    $cases['missing id'] = [$withoutId, 'id must be a non-empty string'];

    $cases['empty id'] = [[...$base, 'id' => ''], 'id must be a non-empty string'];

    $withoutName = $base;
    unset($withoutName['name']);
    $cases['missing name'] = [$withoutName, 'name must be a non-empty string'];

    $cases['non-string name'] = [[...$base, 'name' => 42], 'name must be a non-empty string'];
    $cases['missing counter archive'] = [[...$base, 'counterArchive' => ''], 'counterArchive must be a non-empty string'];

    $withoutSides = $base;
    unset($withoutSides['sides']);
    $cases['missing sides'] = [$withoutSides, 'sides must be an array'];

    $cases['non-array sides'] = [[...$base, 'sides' => 'allies'], 'sides must be an array'];
    $cases['empty sides'] = [[...$base, 'sides' => []], 'sides must be a non-empty array'];
    $cases['non-object side'] = [[...$base, 'sides' => ['bad']], 'each side must be an object'];

    $sideWithoutId = $base;
    unset($sideWithoutId['sides'][0]['id']);
    $cases['missing side id'] = [$sideWithoutId, 'id must be a non-empty string'];

    $sideWithoutName = $base;
    $sideWithoutName['sides'][0]['name'] = '';
    $cases['empty side name'] = [$sideWithoutName, 'name must be a non-empty string'];

    $duplicateSide = $base;
    $duplicateSide['sides'][1]['id'] = 'germans';
    $cases['duplicate side id'] = [$duplicateSide, 'Duplicate side id "germans"'];

    $sideWithoutFormations = $base;
    unset($sideWithoutFormations['sides'][0]['formations']);
    $cases['missing formations'] = [$sideWithoutFormations, 'formations must be an array'];

    $nonObjectFormation = $base;
    $nonObjectFormation['sides'][0]['formations'] = ['bad'];
    $cases['non-object formation'] = [$nonObjectFormation, 'each formation must be an object'];

    $formationWithoutId = $base;
    unset($formationWithoutId['sides'][0]['formations'][0]['id']);
    $cases['missing formation id'] = [$formationWithoutId, 'id must be a non-empty string'];

    $formationWithoutName = $base;
    $formationWithoutName['sides'][0]['formations'][0]['name'] = ' ';
    $cases['empty formation name'] = [$formationWithoutName, 'name must be a non-empty string'];

    $formationWithoutColor = $base;
    unset($formationWithoutColor['sides'][0]['formations'][0]['color']);
    $cases['missing formation color'] = [$formationWithoutColor, 'color must be a #rrggbb hex colour'];

    $badColor = $base;
    $badColor['sides'][0]['formations'][0]['color'] = '#fff';
    $cases['short formation color'] = [$badColor, 'color must be a #rrggbb hex colour'];

    $nonStringColor = $base;
    $nonStringColor['sides'][0]['formations'][0]['color'] = 123456;
    $cases['non-string formation color'] = [$nonStringColor, 'color must be a #rrggbb hex colour'];

    $duplicateFormation = $base;
    $duplicateFormation['sides'][1]['formations'][0]['id'] = 'beta';
    $cases['duplicate formation id'] = [$duplicateFormation, 'Duplicate formation id "beta"'];

    foreach ($cases as [$caseManifest, $expected]) {
        expectFormationFixtureFailure($caseManifest, $archive, $expected);
    }
});

test('rejects missing, unparseable, and malformed counter archives', function (): void {
    $manifest = formationFixtureManifest();
    $manifestJson = json_encode($manifest, JSON_THROW_ON_ERROR);

    expect(fn (): array => compileFormationFixtureJson($manifestJson, null))
        ->toThrow(DomainException::class, 'Counter archive not found')
        ->and(fn (): array => compileFormationFixtureJson($manifestJson, '{bad'))
        ->toThrow(DomainException::class, 'Could not parse counter archive')
        ->and(fn (): array => compileFormationFixtureJson($manifestJson, '[1]'))
        ->toThrow(DomainException::class, 'must be a JSON object');

    $base = formationFixtureArchive();
    $cases = [];

    $withoutRosterId = $base;
    unset($withoutRosterId['rosterId']);
    $cases['missing roster id'] = [$withoutRosterId, 'rosterId must be a non-empty string'];

    $cases['empty roster id'] = [[...$base, 'rosterId' => ''], 'rosterId must be a non-empty string'];
    $cases['mismatched roster id'] = [[...$base, 'rosterId' => 'other'], 'does not match manifest id "fixture"'];

    $withoutSources = $base;
    unset($withoutSources['sources']);
    $cases['missing sources'] = [$withoutSources, 'sources must be an array'];

    $cases['non-array sources'] = [[...$base, 'sources' => 'sheet'], 'sources must be an array'];
    $cases['empty sources'] = [[...$base, 'sources' => []], 'sources must be a non-empty array'];
    $cases['non-object source'] = [[...$base, 'sources' => ['bad']], 'each source must be an object'];

    $sourceWithoutId = $base;
    unset($sourceWithoutId['sources'][0]['id']);
    $cases['missing source id'] = [$sourceWithoutId, 'id must be a non-empty string'];

    $sourceWithoutFront = $base;
    $sourceWithoutFront['sources'][0]['front'] = '';
    $cases['empty source front'] = [$sourceWithoutFront, 'front must be a non-empty string'];

    $sourceWithoutBack = $base;
    unset($sourceWithoutBack['sources'][0]['back']);
    $cases['missing source back'] = [$sourceWithoutBack, 'back must be a non-empty string'];

    $duplicateSource = $base;
    $duplicateSource['sources'][] = $duplicateSource['sources'][0];
    $cases['duplicate source id'] = [$duplicateSource, 'Duplicate source id "sheet-1"'];

    $withoutCounters = $base;
    unset($withoutCounters['counters']);
    $cases['missing counters'] = [$withoutCounters, 'counters must be an array'];

    $cases['non-array counters'] = [[...$base, 'counters' => 'none'], 'counters must be an array'];
    $cases['non-object counter'] = [[...$base, 'counters' => ['bad']], 'must be an object'];

    foreach ($cases as [$caseArchive, $expected]) {
        expectFormationFixtureFailure($manifest, $caseArchive, $expected);
    }
});

test('rejects counter identity, kind, and reference errors', function (): void {
    $manifest = formationFixtureManifest();
    $base = formationFixtureArchive();
    $cases = [];

    $duplicateCounter = $base;
    $duplicateCounter['counters'][1]['id'] = 'ind-allies-2';
    $cases['duplicate counter id'] = [$duplicateCounter, 'Duplicate counter id "ind-allies-2"'];

    $counterWithoutId = $base;
    unset($counterWithoutId['counters'][0]['id']);
    $cases['missing counter id'] = [$counterWithoutId, 'id must be a non-empty string'];

    $unknownKind = $base;
    $unknownKind['counters'][0]['kind'] = 'marker';
    $cases['unknown kind'] = [$unknownKind, 'unknown counter kind "marker"'];

    $nonStringKind = $base;
    $nonStringKind['counters'][0]['kind'] = 7;
    $cases['non-string kind'] = [$nonStringKind, 'unknown counter kind'];

    $counterWithoutName = $base;
    unset($counterWithoutName['counters'][0]['name']);
    $cases['missing counter name'] = [$counterWithoutName, 'name must be a non-empty string'];

    $counterWithoutSheet = $base;
    unset($counterWithoutSheet['counters'][0]['sheetId']);
    $cases['missing sheet id'] = [$counterWithoutSheet, 'sheetId must be a non-empty string'];

    $unknownSource = $base;
    $unknownSource['counters'][0]['sheetId'] = 'sheet-9';
    $cases['unknown source'] = [$unknownSource, 'references unknown source "sheet-9"'];

    $counterWithoutSide = $base;
    unset($counterWithoutSide['counters'][0]['sideId']);
    $cases['missing side id'] = [$counterWithoutSide, 'sideId must be a non-empty string'];

    $unknownSide = $base;
    $unknownSide['counters'][0]['sideId'] = 'neutral';
    $cases['unknown side'] = [$unknownSide, 'references unknown side "neutral"'];

    $withoutFormationKey = $base;
    unset($withoutFormationKey['counters'][0]['formationId']);
    $cases['missing formation id key'] = [$withoutFormationKey, 'formationId is required'];

    $nonStringFormation = $base;
    $nonStringFormation['counters'][0]['formationId'] = 5;
    $cases['non-string formation id'] = [$nonStringFormation, 'formationId must be null or a non-empty string'];

    $emptyFormation = $base;
    $emptyFormation['counters'][0]['formationId'] = '';
    $cases['empty formation id'] = [$emptyFormation, 'formationId must be null or a non-empty string'];

    $missingFront = $base;
    unset($missingFront['counters'][0]['front']);
    $cases['missing front'] = [$missingFront, 'front must be an object'];

    $missingBackKey = $base;
    unset($missingBackKey['counters'][0]['back']);
    $cases['missing back key'] = [$missingBackKey, 'back must be an object or null'];

    $invalidBack = $base;
    $invalidBack['counters'][0]['back'] = 'none';
    $cases['invalid back'] = [$invalidBack, 'back must be an object or null'];

    $unknownFormation = $base;
    $unitIndex = formationCounterIndex($unknownFormation, 'ind-allies-2');
    $unknownFormation['counters'][$unitIndex]['formationId'] = 'missing';
    $cases['unknown formation'] = [$unknownFormation, 'references unknown formation "missing"'];

    $mismatchedSide = $base;
    $unitIndex = formationCounterIndex($mismatchedSide, 'zulu-unit-b');
    $mismatchedSide['counters'][$unitIndex]['sideId'] = 'germans';
    $cases['mismatched unit side'] = [$mismatchedSide, 'side "germans" does not match formation "zulu" side "allies"'];

    $hqWithoutFormation = $base;
    $hqIndex = formationCounterIndex($hqWithoutFormation, 'zulu-hq');
    $hqWithoutFormation['counters'][$hqIndex]['formationId'] = null;
    $cases['hq without formation'] = [$hqWithoutFormation, 'must reference a formation'];

    $mismatchedHqSide = $base;
    $hqIndex = formationCounterIndex($mismatchedHqSide, 'zulu-hq');
    $mismatchedHqSide['counters'][$hqIndex]['sideId'] = 'germans';
    $cases['mismatched hq side'] = [$mismatchedHqSide, 'side "germans" does not match formation "zulu" side "allies"'];

    $trainsWithoutFormation = $base;
    $trainIndex = formationCounterIndex($trainsWithoutFormation, 'zulu-combat-trains');
    $trainsWithoutFormation['counters'][$trainIndex]['formationId'] = null;
    $cases['trains without formation'] = [$trainsWithoutFormation, 'must reference a formation'];

    $mismatchedTrainsSide = $base;
    $trainIndex = formationCounterIndex($mismatchedTrainsSide, 'beta-combat-trains');
    $mismatchedTrainsSide['counters'][$trainIndex]['sideId'] = 'allies';
    $cases['mismatched trains side'] = [$mismatchedTrainsSide, 'side "allies" does not match formation "beta" side "germans"'];

    $duplicateHq = $base;
    $hqIndex = formationCounterIndex($duplicateHq, 'zulu-hq');
    $extraHq = $duplicateHq['counters'][$hqIndex];
    $extraHq['id'] = 'zulu-hq-2';
    $duplicateHq['counters'][] = $extraHq;
    $cases['duplicate formation hq'] = [$duplicateHq, 'Duplicate HQ counter for formation "zulu"'];

    $invalidArtilleryString = $base;
    $hqIndex = formationCounterIndex($invalidArtilleryString, 'alpha-hq');
    $invalidArtilleryString['counters'][$hqIndex]['front']['intrinsicArtillery'] = '2';
    $cases['non-integer intrinsic artillery'] = [$invalidArtilleryString, 'intrinsicArtillery must be a non-negative integer'];

    $invalidArtilleryNegative = $base;
    $hqIndex = formationCounterIndex($invalidArtilleryNegative, 'alpha-hq');
    $invalidArtilleryNegative['counters'][$hqIndex]['front']['intrinsicArtillery'] = -1;
    $cases['negative intrinsic artillery'] = [$invalidArtilleryNegative, 'intrinsicArtillery must be a non-negative integer'];

    $cases['missing formation hq'] = [formationArchiveWithoutCounter($base, 'beta-hq'), 'Formation "beta" is missing an HQ counter'];

    foreach ($cases as [$caseArchive, $expected]) {
        expectFormationFixtureFailure($manifest, $caseArchive, $expected);
    }
});

test('rejects malformed unit side data, invalid AV data, and step mismatches', function (): void {
    $manifest = formationFixtureManifest();
    $base = formationFixtureArchive();
    $unitIndex = formationCounterIndex($base, 'zulu-unit-b');
    $cases = [];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['steps']);
    $cases['missing front steps'] = [$case, 'front: steps must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['steps'] = '2';
    $cases['string front steps'] = [$case, 'front: steps must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['steps'] = -1;
    $cases['negative front steps'] = [$case, 'front: steps must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['back']['steps'] = '2';
    $cases['string back steps'] = [$case, 'back: steps must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['back']['steps'] = 3;
    $cases['step mismatch'] = [$case, 'back steps 3 do not match front steps 2'];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['av']);
    $cases['missing av key'] = [$case, 'front: av is required'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av'] = 'red';
    $cases['non-object av'] = [$case, 'front: av must be null or an object'];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['av']['value']);
    $cases['missing av value'] = [$case, 'front: av.value must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av']['value'] = '2';
    $cases['string av value'] = [$case, 'front: av.value must be a non-negative integer'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av']['value'] = -1;
    $cases['negative av value'] = [$case, 'front: av.value must be a non-negative integer'];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['av']['type']);
    $cases['missing av type'] = [$case, 'front: av.type must be a non-empty string'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av']['type'] = '';
    $cases['empty av type'] = [$case, 'front: av.type must be a non-empty string'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av']['type'] = 5;
    $cases['non-string av type'] = [$case, 'front: av.type must be a non-empty string'];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['supportLabeled']);
    $cases['missing supportLabeled'] = [$case, 'front: supportLabeled must be a boolean'];

    $case = $base;
    $case['counters'][$unitIndex]['front']['supportLabeled'] = 'no';
    $cases['non-boolean supportLabeled'] = [$case, 'front: supportLabeled must be a boolean'];

    $case = $base;
    unset($case['counters'][$unitIndex]['front']['static']);
    $cases['missing static'] = [$case, 'front: static must be a boolean'];

    $case = $base;
    $case['counters'][$unitIndex]['back']['static'] = 1;
    $cases['non-boolean back static'] = [$case, 'back: static must be a boolean'];

    $supportOnlyIndex = formationCounterIndex($base, 'alpha-support-only');
    $case = $base;
    $case['counters'][$supportOnlyIndex]['front']['av'] = null;
    $cases['support-labelled front without av'] = [
        $case,
        'Invalid counter "alpha-support-only" front is Support-labelled but has no AV.',
    ];

    $bothSupportIndex = formationCounterIndex($base, 'alpha-both-support');
    $case = $base;
    $case['counters'][$bothSupportIndex]['back']['av'] = null;
    $cases['support-labelled back without av'] = [
        $case,
        'Invalid counter "alpha-both-support" back is Support-labelled but has no AV.',
    ];

    $case = $base;
    $case['counters'][$unitIndex]['front']['av']['type'] = 'yellow';
    $cases['unknown av type'] = [$case, 'has AV but no valid Support type (got "yellow")'];

    $case = $base;
    $case['counters'][$unitIndex]['back']['av']['type'] = 'yellow';
    $cases['unknown back av type'] = [$case, 'back has unknown AV type "yellow"'];

    $supportPrefIndex = formationCounterIndex($base, 'beta-support-pref');
    $case = $base;
    $case['counters'][$supportPrefIndex]['back']['av']['type'] = 'orange';
    $cases['unknown support side av type'] = [$case, 'has AV but no valid Support type (got "orange")'];

    foreach ($cases as [$caseArchive, $expected]) {
        expectFormationFixtureFailure($manifest, $caseArchive, $expected);
    }
});
