<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Subscription;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class StoreSubscriptionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var System $system */
        $system = $this->route('system');

        /** @var User $user */
        $user = $this->user();

        $subscriberId = $this->input('user_id');

        if ($subscriberId === null || $subscriberId === $user->id) {
            $subscriber = $user;
        } elseif (is_string($subscriberId)) {
            $subscriber = new User();
            $subscriber->id = $subscriberId;
        } else {
            $subscriber = null;
        }

        return $user->can('create', [Subscription::class, $system, $subscriber]);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'user_id' => ['sometimes', 'string', 'exists:users,id'],
            'editor' => ['exclude_without:user_id', 'boolean'],
        ];
    }
}
