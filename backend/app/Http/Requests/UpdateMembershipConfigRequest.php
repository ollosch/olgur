<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\System;
use App\Models\User;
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
            'config.selected_module_id' => ['sometimes', 'nullable', 'string', 'max:26', $selectableModuleIdRule],
        ];
    }
}
