<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * Tries counted before they are made (LoginFailures, TwoFactorGuesses), so
 * requests sent at once cannot all pass the check. Not RateLimiter::hit():
 * when two requests open the window together, it can write the counter back
 * to 1. add() creates a row once and increment() locks it, so no try is lost.
 * The keys are RateLimiter's, whose availableIn() and clear() work on them.
 */
final class HourlyBudget
{
    public const int SECONDS = 3600;

    /** Takes one try; false when the hour's tries are used up. */
    public static function take(string $key, int $max): bool
    {
        Cache::add($key.':timer', now()->addSeconds(self::SECONDS)->getTimestamp(), self::SECONDS);
        Cache::add($key, 0, self::SECONDS);

        return Cache::increment($key) <= $max;
    }
}
