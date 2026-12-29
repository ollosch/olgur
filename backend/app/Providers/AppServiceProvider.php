<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\GameDatum;
use App\Models\IndexEntry;
use App\Models\ModuleDraftChange;
use App\Models\Rule;
use App\Models\User;
use App\Policies\ContentPolicy;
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

        Gate::policy(Rule::class, ContentPolicy::class);
        Gate::policy(IndexEntry::class, ContentPolicy::class);
        Gate::policy(GameDatum::class, ContentPolicy::class);
        Gate::policy(ModuleDraftChange::class, ContentPolicy::class);

        RateLimiter::for('password-reset', function (Request $request): Limit {
            $email = $request->input('email');
            $key = (is_string($email) ? Str::lower($email) : '').'|'.$request->ip();

            return Limit::perMinute(3)->by(Str::transliterate($key));
        });
    }
}
