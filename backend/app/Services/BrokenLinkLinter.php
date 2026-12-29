<?php

declare(strict_types=1);

namespace App\Services;

use App\Data\BrokenReference;
use App\Enums\BrokenReferenceKind;
use App\Enums\BrokenReferenceReason;

/**
 * Reports dangling rule references across a system's loaded content.
 *
 * The lint is a pure, deterministic function over already-loaded content: it
 * performs no database access. Callers load rules and index entries, describe
 * each module as a plain array (including Rule tree metadata for document
 * order), and receive a list of {@see BrokenReference} records for every
 * reference that does not resolve.
 */
final class BrokenLinkLinter
{
    /**
     * Rule-number chapters whose references are temporarily ignored by the lint.
     *
     * These ASL chapters are gradually being (re)admitted; until their content
     * is complete, references into them are suppressed so the report focuses on
     * the chapters that are currently expected to be clean.
     *
     * @var list<string>
     */
    private const array IGNORED_CHAPTERS = ['F', 'O', 'P', 'Q', 'R', 'S', 'T'];

    /**
     * @return list<string>
     */
    public static function ignoredChapters(): array
    {
        return self::IGNORED_CHAPTERS;
    }

    /**
     * @param  list<array{
     *     id?: string,
     *     slug: string,
     *     is_core: bool,
     *     active?: bool,
     *     load_failed?: bool,
     *     readable?: bool,
     *     rules: list<array{
     *         id?: string,
     *         number: string,
     *         content?: string,
     *         parent_id?: string|null,
     *         sort_order?: int
     *     }>,
     *     entries: list<array{term: string, refs: list<string>}>
     * }>  $modules
     * @return list<BrokenReference>
     */
    public static function lint(bool $globalRuleNumbers, array $modules): array
    {
        $resolver = RuleReferenceResolver::forSystem($globalRuleNumbers, $modules);
        $broken = [];

        foreach ($modules as $module) {
            $moduleId = $module['id'] ?? $module['slug'];

            foreach ($module['rules'] as $rule) {
                foreach (RuleReferenceParser::extractReferenceKeys($rule['content'] ?? '') as $key) {
                    $reference = RuleReferenceParser::parseReference($key);

                    if (self::isIgnoredChapter($reference['number'])) {
                        continue;
                    }

                    $resolution = $resolver->resolve($key, ['moduleId' => $moduleId]);
                    $reason = self::lintReason($resolution['reason']);

                    if (! $reason instanceof BrokenReferenceReason) {
                        continue;
                    }

                    $broken[] = new BrokenReference(
                        module: $module['slug'],
                        location: $rule['number'],
                        kind: BrokenReferenceKind::Rule,
                        reference: self::render($reference),
                        reason: $reason,
                    );
                }
            }

            foreach ($module['entries'] as $entry) {
                foreach ($entry['refs'] as $ref) {
                    $reference = RuleReferenceParser::parseReference($ref);

                    if (self::isIgnoredChapter($reference['number'])) {
                        continue;
                    }

                    $resolution = $resolver->resolve($ref, ['moduleId' => $moduleId]);
                    $reason = self::lintReason($resolution['reason']);

                    if (! $reason instanceof BrokenReferenceReason) {
                        continue;
                    }

                    $broken[] = new BrokenReference(
                        module: $module['slug'],
                        location: $entry['term'],
                        kind: BrokenReferenceKind::Index,
                        reference: $ref,
                        reason: $reason,
                    );
                }
            }
        }

        return $broken;
    }

    /**
     * Whether a rule reference's number belongs to a temporarily ignored chapter.
     *
     * A range reference is ignored when its leading chapter letter matches; its
     * endpoints always share the same chapter in practice.
     */
    private static function isIgnoredChapter(string $number): bool
    {
        $chapter = mb_strtoupper(mb_substr($number, 0, 1));

        return in_array($chapter, self::IGNORED_CHAPTERS, true);
    }

    private static function lintReason(?string $reason): ?BrokenReferenceReason
    {
        return match ($reason) {
            'unknown_number' => BrokenReferenceReason::UnknownNumber,
            'unknown_slug' => BrokenReferenceReason::UnknownSlug,
            'reversed_range' => BrokenReferenceReason::ReversedRange,
            'invalid_range' => BrokenReferenceReason::InvalidRange,
            default => null,
        };
    }

    /**
     * @param  array{slug: string|null, number: string, label: string|null}  $reference
     */
    private static function render(array $reference): string
    {
        $key = $reference['slug'] === null ? '' : $reference['slug'].':';
        $key .= $reference['number'];
        $key .= $reference['label'] === null ? '' : '#'.$reference['label'];

        return '{{L:'.$key.'}}';
    }
}
