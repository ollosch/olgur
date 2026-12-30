<?php

declare(strict_types=1);

namespace App\Data;

use Illuminate\Contracts\Database\Eloquent\Castable;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * Value object representing a Membership's config JSON column.
 *
 * @see \App\Models\Membership::$config
 * @see \App\Http\Requests\UpdateMembershipConfigRequest
 */
final readonly class MembershipConfig implements Castable
{
    /** Valid quickslot digit keys, shared by request validation and normalization. */
    public const array QUICKSLOT_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    /**
     * @param  array<int, array{type: 'rule', id: string, mode: 'draft'|'release', label: string, sublabel: string|null}>  $bookmarks
     * @param  array{hidden_topics: array<int, string>}  $sop
     * @param  array{pto: bool, dto: bool, bookmarks: array<int, string>}  $terrainChart
     * @param  array<int|string, array{type: 'tool'|'table', target: string}>  $quickslots
     */
    public function __construct(
        /** Per-system rule bookmarks stored by the frontend. */
        public array $bookmarks,
        /** Sequence of Play preferences keyed by tool. */
        public array $sop,
        /** Terrain Effects Chart preferences keyed by tool. */
        public array $terrainChart,
        /** Per-system number-row quickslot bindings keyed by digit 0-9. */
        public array $quickslots = [],
        /** The single module currently selected, or null when all subscribed modules are active. */
        public ?string $selectedModuleId = null,
    ) {}

    /**
     * Construct from a raw array (e.g. decoded from JSON or request input).
     * Missing keys fall back to safe defaults so partial arrays are tolerated.
     *
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        $bookmarks = [];
        if (is_array($data['bookmarks'] ?? null)) {
            foreach ($data['bookmarks'] as $bookmark) {
                if (! is_array($bookmark)) {
                    continue;
                }

                $type = $bookmark['type'] ?? null;
                $id = $bookmark['id'] ?? null;
                $mode = $bookmark['mode'] ?? null;
                $label = $bookmark['label'] ?? null;
                $sublabel = $bookmark['sublabel'] ?? null;
                if ($type !== 'rule') {
                    continue;
                }

                if (! is_string($id)) {
                    continue;
                }

                if (! in_array($mode, ['draft', 'release'], true)) {
                    continue;
                }

                if (! is_string($label)) {
                    continue;
                }

                if (! array_key_exists('sublabel', $bookmark)) {
                    continue;
                }

                if ($sublabel !== null && ! is_string($sublabel)) {
                    continue;
                }

                $bookmarks[] = [
                    'type' => 'rule',
                    'id' => $id,
                    'mode' => $mode,
                    'label' => $label,
                    'sublabel' => $sublabel,
                ];
            }
        }

        $sopData = is_array($data['sop'] ?? null) ? $data['sop'] : [];
        $hiddenTopics = is_array($sopData['hidden_topics'] ?? null)
            ? array_values(array_filter($sopData['hidden_topics'], is_string(...)))
            : [];

        $terrainChartData = is_array($data['terrain_chart'] ?? null) ? $data['terrain_chart'] : [];
        $terrainChartPto = is_bool($terrainChartData['pto'] ?? null) && $terrainChartData['pto'];
        $terrainChartDto = is_bool($terrainChartData['dto'] ?? null) && $terrainChartData['dto'];
        $terrainChartBookmarks = is_array($terrainChartData['bookmarks'] ?? null)
            ? array_values(array_filter($terrainChartData['bookmarks'], is_string(...)))
            : [];

        $quickslotsRaw = $data['quickslots'] ?? null;
        if (is_object($quickslotsRaw)) {
            $quickslotsRaw = get_object_vars($quickslotsRaw);
        }

        $quickslots = [];
        if (is_array($quickslotsRaw)) {
            foreach ($quickslotsRaw as $digit => $entry) {
                $digitKey = is_int($digit) ? (string) $digit : $digit;
                if (! in_array($digitKey, self::QUICKSLOT_DIGITS, true)) {
                    continue;
                }

                if (! is_array($entry)) {
                    continue;
                }

                $type = $entry['type'] ?? null;
                $target = $entry['target'] ?? null;
                if (! in_array($type, ['tool', 'table'], true)) {
                    continue;
                }

                if (! is_string($target)) {
                    continue;
                }

                if ($target === '') {
                    continue;
                }

                if (mb_strlen($target) > 255) {
                    continue;
                }

                $quickslots[$digit] = [
                    'type' => $type,
                    'target' => $target,
                ];
            }
        }

        $selectedModuleId = is_string($data['selected_module_id'] ?? null)
            ? $data['selected_module_id']
            : null;

        return new self(
            bookmarks: $bookmarks,
            sop: ['hidden_topics' => $hiddenTopics],
            terrainChart: [
                'pto' => $terrainChartPto,
                'dto' => $terrainChartDto,
                'bookmarks' => $terrainChartBookmarks,
            ],
            quickslots: $quickslots,
            selectedModuleId: $selectedModuleId,
        );
    }

    /**
     * @param  array<array-key, mixed>  $arguments
     * @return CastsAttributes<self, self|array<string, mixed>>
     */
    public static function castUsing(array $arguments): CastsAttributes
    {
        return new class implements CastsAttributes
        {
            /**
             * @param  array<string, mixed>  $attributes
             */
            public function get(Model $model, string $key, mixed $value, array $attributes): MembershipConfig
            {
                /** @var array<string, mixed> $data */
                $data = json_decode(is_string($value) ? $value : '', true) ?? [];

                return MembershipConfig::fromArray($data);
            }

            /**
             * @param  array<string, mixed>  $attributes
             * @param  MembershipConfig|array<string, mixed>  $value
             */
            public function set(Model $model, string $key, mixed $value, array $attributes): string
            {
                if (is_array($value)) {
                    $value = MembershipConfig::fromArray($value);
                }

                return json_encode($value->toJsonArray()) ?: '{}';
            }
        };
    }

    /**
     * Serialize back to the array shape stored in the JSON column.
     *
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'bookmarks' => $this->bookmarks,
            'sop' => $this->sop,
            'terrain_chart' => $this->terrainChart,
            'quickslots' => $this->quickslots,
            'selected_module_id' => $this->selectedModuleId,
        ];
    }

    /**
     * Serialize for JSON storage and API output. Quickslots are keyed by
     * digits, so the map is encoded as a JSON object even for keys 0..n.
     *
     * @return array<string, mixed>
     */
    public function toJsonArray(): array
    {
        $data = $this->toArray();
        $data['quickslots'] = (object) $this->quickslots;

        return $data;
    }
}
