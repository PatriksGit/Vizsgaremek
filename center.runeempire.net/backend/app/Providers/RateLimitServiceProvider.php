<?php

namespace App\Providers;

use App\Exceptions\ApiErrorResponse;
use App\Models\Account;
use App\Support\RateLimitClient;
use Closure;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

/**
 * The named rate limiters behind the routes' throttle:... middleware. The
 * numbers come from config/rate_limits.php (the RATE_LIMITS_* lines in .env).
 * Within one limiter every limit needs its own key, or they would share one counter, and the longest one
 * comes first: the first spent limit writes the answer, and its wait must be the real one.
 */
class RateLimitServiceProvider extends ServiceProvider
{
    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('register', fn (Request $request): array => [
            Limit::perDay(config('rate_limits.register.per_day'))->by('day:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
            Limit::perHour(config('rate_limits.register.per_hour'))->by('hour:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
            Limit::perMinute(config('rate_limits.register.per_minute'))->by('minute:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
        ]);

        RateLimiter::for('register-verify', fn (Request $request): Limit => Limit::perMinute(config('rate_limits.register_verify.per_minute'))->by(RateLimitClient::of($request))->response(self::tooManyAttempts()));

        RateLimiter::for('login', function (Request $request): array {
            $username = $request->input('username');
            $usernameKey = is_string($username) ? Account::usernameFor($username) : '';

            return [
                Limit::perMinute(config('rate_limits.login.per_minute'))->by('user:'.$usernameKey.'|'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
                Limit::perMinute(config('rate_limits.login.per_minute_per_ip'))->by('ip:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
            ];
        });

        // Per login session, not per account: a copied session must not use up the tries of the owner, who throws
        // it out with this very change. A new session id needs a login, so it gives no new guesses. The hour's
        // limit has the login's number but its own counter: these guesses come on top of the login's.
        RateLimiter::for('password-change', fn (Request $request): array => [
            Limit::perHour(config('rate_limits.login_failures.per_hour'))->by('hour:'.$request->session()->getId())->response(self::tooManyAttempts()),
            Limit::perMinute(config('rate_limits.password_change.per_minute'))->by('minute:'.$request->session()->getId())->response(self::tooManyAttempts()),
        ]);

        RateLimiter::for('password-forgot', fn (Request $request): array => [
            Limit::perDay(config('rate_limits.password_forgot.per_day'))->by('day:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
            Limit::perHour(config('rate_limits.password_forgot.per_hour'))->by('hour:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
            Limit::perMinute(config('rate_limits.password_forgot.per_minute'))->by('minute:'.RateLimitClient::of($request))->response(self::tooManyAttempts()),
        ]);

        // Per account once logged in (switching 2FA on and off), per IP at the login's code step.
        RateLimiter::for('two-factor', fn (Request $request): Limit => Limit::perMinute(config('rate_limits.two_factor.per_minute'))->by($request->user() ? 'account:'.$request->user()->getAuthIdentifier() : 'ip:'.RateLimitClient::of($request))->response(self::tooManyAttempts()));

        RateLimiter::for('password-reset', fn (Request $request): Limit => Limit::perMinute(config('rate_limits.password_reset.per_minute'))->by(RateLimitClient::of($request))->response(self::tooManyAttempts()));

        RateLimiter::for('player-search', self::perAccount('player_search'));
        RateLimiter::for('player-profile', self::perAccount('player_profile'));
        RateLimiter::for('rank-purchase', self::perAccount('rank_purchase'));
        RateLimiter::for('rune-transfer', self::perAccount('rune_transfer'));
        RateLimiter::for('rune-log', self::perAccount('rune_log'));
        RateLimiter::for('management', self::perAccount('management'));
        RateLimiter::for('management-search', self::perAccount('management_search'));
        RateLimiter::for('management-actions', self::perAccount('management_actions'));

        RateLimiter::for('rank-images', fn (Request $request): Limit => Limit::perMinute(config('rate_limits.rank_images.per_minute'))->by(RateLimitClient::of($request))->response(self::tooManyAttempts()));

        RateLimiter::for('skins', fn (Request $request): Limit => Limit::perMinute(config('rate_limits.skins.per_minute'))->by(RateLimitClient::of($request))->response(self::tooManyAttempts()));
    }

    /**
     * The logged-in account's requests in a minute, by the limit's name in config/rate_limits.php.
     *
     * @return Closure(Request): Limit
     */
    private static function perAccount(string $name): Closure
    {
        return fn (Request $request): Limit => Limit::perMinute(config("rate_limits.{$name}.per_minute"))->by('account:'.$request->user()?->getAuthIdentifier())->response(self::tooManyAttempts());
    }

    /**
     * The 429 answer in Hungarian, with the wait from Retry-After: the
     * framework's own "Too Many Attempts." is a fixed English string.
     *
     * @return Closure(Request, array<string, int|string>): JsonResponse
     */
    private static function tooManyAttempts(): Closure
    {
        return function (Request $request, array $headers): JsonResponse {
            $seconds = (int) $headers['Retry-After'];
            $wait = match (true) {
                $seconds < 60 => $seconds.' másodperc',
                $seconds <= 3600 => (int) ceil($seconds / 60).' perc',
                default => (int) ceil($seconds / 3600).' óra',
            };

            return ApiErrorResponse::make('too_many_requests', "Túl sok próbálkozás. Próbáld újra {$wait} múlva.", 429, $headers);
        };
    }
}
