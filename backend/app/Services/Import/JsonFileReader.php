<?php

declare(strict_types=1);

namespace App\Services\Import;

final readonly class JsonFileReader
{
    /**
     * Read a JSON file, stripping line and block comments before decoding.
     * Uses a state machine so comment markers inside string values are left untouched.
     */
    public function read(string $path): mixed
    {
        $raw = (string) file_get_contents($path);

        // Split into individual bytes so the loop uses no integer indexing,
        // avoiding the mb_str_functions Pint rule while remaining correct for
        // multibyte UTF-8 content (JSON structural characters are all ASCII).
        /** @var list<string> $bytes */
        $bytes = mb_str_split($raw);
        $count = count($bytes);
        $out = '';
        $i = 0;
        $inString = false;

        while ($i < $count) {
            $ch = $bytes[$i];

            if ($inString) {
                if ($ch === '\\' && $i + 1 < $count) {
                    $out .= $ch.$bytes[$i + 1];
                    $i += 2;

                    continue;
                }

                if ($ch === '"') {
                    $inString = false;
                }

                $out .= $ch;
                $i++;

                continue;
            }

            if ($ch === '"') {
                $inString = true;
                $out .= $ch;
                $i++;

                continue;
            }

            if ($ch === '/' && $i + 1 < $count && $bytes[$i + 1] === '/') {
                $i += 2;
                while ($i < $count && $bytes[$i] !== "\n" && $bytes[$i] !== "\r") {
                    $i++;
                }

                continue;
            }

            if ($ch === '/' && $i + 1 < $count && $bytes[$i + 1] === '*') {
                $i += 2;
                while ($i + 1 < $count && ($bytes[$i] !== '*' || $bytes[$i + 1] !== '/')) {
                    $i++;
                }

                $i += 2;

                continue;
            }

            $out .= $ch;
            $i++;
        }

        // Strip trailing commas left behind by commented-out lines, e.g. ["a",\n// "b"\n]
        $out = (string) preg_replace('/,(\s*[}\]])/', '$1', $out);

        return json_decode($out, true);
    }
}
