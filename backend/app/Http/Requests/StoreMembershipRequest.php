<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Membership;
use App\Models\System;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class StoreMembershipRequest extends FormRequest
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

        $memberId = $this->input('user_id');

        if ($memberId === null || $memberId === $user->id) {
            $member = $user;
        } elseif (is_string($memberId)) {
            $member = new User();
            $member->id = $memberId;
        } else {
            $member = null;
        }

        return $user->can('create', [Membership::class, $system, $member]);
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
            'admin' => ['exclude_without:user_id', 'boolean'],
            'config' => ['present', 'array'],
        ];
    }
}
