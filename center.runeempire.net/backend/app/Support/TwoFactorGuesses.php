<?php

namespace App\Support;

use App\Exceptions\Auth\TwoFactorGuessesSpent;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The wrong 2FA codes an account may give in an hour, at login, switching
 * 2FA off and the password reset together. Keyed on the account, not the
 * browser or the IP: someone who knows the password could open any number
 * of sessions, and a 6-digit code must not be guessable that way.
 */
class TwoFactorGuesses
{
    /**
     * Take one guess before the code is looked at, or refuse when none is
     * left. Counted first, so codes sent at once cannot all pass the check.
     *
     * @throws TwoFactorGuessesSpent
     */
    public static function take(int $accountId): void
    {
        if (! HourlyBudget::take(self::key($accountId), config('rate_limits.two_factor_guesses.per_hour'))) {
            throw new TwoFactorGuessesSpent(RateLimiter::availableIn(self::key($accountId)));
        }
    }

    /** The guess was no wrong code after all. */
    public static function giveBack(int $accountId): void
    {
        Cache::decrement(self::key($accountId));
    }

    public static function clear(int $accountId): void
    {
        RateLimiter::clear(self::key($accountId));
    }

    private static function key(int $accountId): string
    {
        return 'two-factor-guess:'.$accountId;
    }
}
