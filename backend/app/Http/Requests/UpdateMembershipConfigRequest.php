<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Data\MembershipConfig;
use App\Models\System;
use App\Models\User;
use Closure;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateMembershipConfigRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $system = $this->route('system');
        $systemId = $system instanceof System ? $system->id : null;

        $user = $this->user();
        $userId = $user instanceof User ? $user->id : null;

        $selectableModuleIdRule = Rule::exists('modules', 'id')
            ->where(function (QueryBuilder $query) use ($systemId, $userId): void {
                $query->where('system_id', $systemId)
                    ->whereExists(function (QueryBuilder $subscriptionQuery) use ($userId): void {
                        $subscriptionQuery->selectRaw('1')
                            ->from('subscriptions')
                            ->whereColumn('subscriptions.module_id', 'modules.id')
                            ->where('subscriptions.user_id', $userId);
                    });
            });

        return [
            'config' => ['required', 'array'],
            'config.bookmarks' => ['sometimes', 'array', 'max:500'],
            'config.bookmarks.*.type' => ['required_with:config.bookmarks', 'string', 'in:rule'],
            'config.bookmarks.*.id' => ['required_with:config.bookmarks', 'string', 'max:26'],
            'config.bookmarks.*.mode' => ['required_with:config.bookmarks', 'string', 'in:draft,release'],
            'config.bookmarks.*.label' => ['required_with:config.bookmarks', 'string', 'max:255'],
            'config.bookmarks.*.sublabel' => ['present', 'nullable', 'string', 'max:64'],
            'config.sop' => ['sometimes', 'array'],
            'config.sop.hidden_topics' => ['sometimes', 'array', 'max:500'],
            'config.sop.hidden_topics.*' => ['string'],
            'config.terrain_chart' => ['sometimes', 'array'],
            'config.terrain_chart.pto' => ['sometimes', 'boolean'],
            'config.terrain_chart.dto' => ['sometimes', 'boolean'],
            'config.terrain_chart.bookmarks' => ['sometimes', 'array', 'max:500'],
            'config.terrain_chart.bookmarks.*' => ['string'],
            'config.quickslots' => [
                'sometimes',
                'array',
                'max:10',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (! is_array($value)) {
                        return;
                    }

                    foreach (array_keys($value) as $key) {
                        if (! in_array((string) $key, MembershipConfig::QUICKSLOT_DIGITS, true)) {
                            $fail('The quickslots keys must be single digits from 0 to 9.');

                            return;
                        }
                    }
                },
            ],
            'config.quickslots.*' => ['array'],
            'config.quickslots.*.type' => ['required_with:config.quickslots', 'string', 'in:tool,table'],
            'config.quickslots.*.target' => ['required_with:config.quickslots', 'string', 'min:1', 'max:255'],
            'config.selected_module_id' => ['sometimes', 'nullable', 'string', 'max:26', $selectableModuleIdRule],
        ];
    }
}
