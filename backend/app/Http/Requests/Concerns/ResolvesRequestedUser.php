<?php

declare(strict_types=1);

namespace App\Http\Requests\Concerns;

use App\Models\User;

/**
 * Resolves the user targeted by a membership or subscription create request
 * from the untrusted `user_id` input without touching the database.
 */
trait ResolvesRequestedUser
{
    /**
     * Missing input or the authenticated user's own id resolves to the current
     * user; any other string id resolves to an unsaved User carrying that id;
     * non-string input resolves to null so policy authorization denies it.
     */
    protected function requestedUser(User $currentUser): ?User
    {
        $requestedId = $this->input('user_id');

        if ($requestedId === null || $requestedId === $currentUser->id) {
            return $currentUser;
        }

        if (is_string($requestedId)) {
            $user = new User();
            $user->id = $requestedId;

            return $user;
        }

        return null;
    }
}
