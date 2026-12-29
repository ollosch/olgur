<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Membership;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

final class UpdateMembershipRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        /** @var Membership $membership */
        $membership = $this->route('membership');

        /** @var User $user */
        $user = $this->user();

        return $user->can('update', $membership);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'admin' => ['required', 'boolean'],
        ];
    }
}
