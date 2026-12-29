<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

final class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::before(
            fn (User $user): ?bool => $user->super_admin ? true : null
        );

        RateLimiter::for('password-reset', function (Request $request): Limit {
            $email = $request->input('email');
            $key = (is_string($email) ? Str::lower($email) : '').'|'.$request->ip();

            return Limit::perMinute(3)->by(Str::transliterate($key));
        });
    }
}
