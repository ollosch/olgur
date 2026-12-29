<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Pure helper for parsing rule-reference tokens embedded in rule content.
 *
 * A reference is trimmed, then the first `#` splits an optional label from the
 * resolution metadata, and the first `:` splits an optional module qualifier
 * from the Rule number or range. A range splits on the first `-` in the number
 * portion, trims its endpoints, and inherits a whole-range qualifier on
 * endpoints without an explicit qualifier.
 */
final class RuleReferenceParser
{
    private const string TOKEN_PATTERN = '/\{\{L:([^}]+)\}\}/';

    /**
     * Extract every raw rule-link token key in content.
     *
     * @return list<string>
     */
    public static function extractReferenceKeys(string $content): array
    {
        preg_match_all(self::TOKEN_PATTERN, $content, $matches);

        return $matches[1];
    }

    /**
     * Extract every rule-link token in content as a parsed reference.
     *
     * @return list<array{slug: string|null, number: string, label: string|null}>
     */
    public static function extractReferences(string $content): array
    {
        return array_map(self::parseReference(...), self::extractReferenceKeys($content));
    }

    /**
     * @return array{slug: string|null, number: string, label: string|null}
     */
    public static function parseReference(string $key): array
    {
        $label = null;
        $hashPosition = mb_strpos($key, '#');

        if ($hashPosition !== false) {
            $rawLabel = mb_trim(mb_substr($key, $hashPosition + 1));
            $label = $rawLabel === '' ? null : $rawLabel;
            $key = mb_substr($key, 0, $hashPosition);
        }

        $key = mb_trim($key);
        $slug = null;
        $number = $key;
        $colonPosition = mb_strpos($key, ':');

        if ($colonPosition !== false) {
            $rawSlug = mb_trim(mb_substr($key, 0, $colonPosition));
            $slug = $rawSlug === '' ? null : $rawSlug;
            $number = mb_trim(mb_substr($key, $colonPosition + 1));
        }

        return ['slug' => $slug, 'number' => self::normalizeRangeWhitespace($number), 'label' => $label];
    }

    /**
     * Split a range reference into normalized endpoint references. Returns null
     * for a single (non-range) reference.
     *
     * @return array{from: string, to: string}|null
     */
    public static function parseRange(string $key): ?array
    {
        $parsed = self::parseReference($key);
        $number = $parsed['number'];
        $dashPosition = mb_strpos($number, '-');

        if ($dashPosition === false) {
            return null;
        }

        $from = self::parseEndpoint(mb_trim(mb_substr($number, 0, $dashPosition)), $parsed['slug']);
        $to = self::parseEndpoint(mb_trim(mb_substr($number, $dashPosition + 1)), $parsed['slug']);

        return ['from' => self::formatEndpoint($from), 'to' => self::formatEndpoint($to)];
    }

    /**
     * The case-folded Rule-number key used for module-local and global lookup.
     */
    public static function normalizeNumber(string $number): string
    {
        return mb_strtolower(mb_trim($number));
    }

    private static function normalizeRangeWhitespace(string $number): string
    {
        $dashPosition = mb_strpos($number, '-');

        if ($dashPosition === false) {
            return $number;
        }

        $from = mb_trim(mb_substr($number, 0, $dashPosition));
        $to = mb_trim(mb_substr($number, $dashPosition + 1));

        return $from.'-'.$to;
    }

    /**
     * @return array{slug: string|null, number: string}
     */
    private static function parseEndpoint(string $endpoint, ?string $fallbackSlug): array
    {
        $slug = null;
        $number = $endpoint;
        $colonPosition = mb_strpos($endpoint, ':');

        if ($colonPosition !== false) {
            $rawSlug = mb_trim(mb_substr($endpoint, 0, $colonPosition));
            $slug = $rawSlug === '' ? null : $rawSlug;
            $number = mb_trim(mb_substr($endpoint, $colonPosition + 1));
        }

        return ['slug' => $slug ?? $fallbackSlug, 'number' => $number];
    }

    /**
     * @param  array{slug: string|null, number: string}  $endpoint
     */
    private static function formatEndpoint(array $endpoint): string
    {
        return $endpoint['slug'] === null ? $endpoint['number'] : $endpoint['slug'].':'.$endpoint['number'];
    }
}
