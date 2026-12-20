<?php

namespace App\Support;

use App\Exceptions\Auth\TwoFactorGuessesSpent;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The wrong 2FA codes an account may give in an hour: one budget for the
 * login and switching 2FA off, one for the password reset. Keyed on the
 * account, not the browser or the IP: someone who knows the password could
 * open any number of sessions, and a 6-digit code must not be guessable that
 * way. The reset has its own, because it is the owner's way back in: whoever
 * has the password or a copied session could use up a shared one every hour.
 */
class TwoFactorGuesses
{
    /**
     * Take one guess before the code is looked at, or refuse when none is
     * left. Counted first, so codes sent at once cannot all pass the check.
     *
     * @throws TwoFactorGuessesSpent
     */
    public static function take(int $accountId, bool $forReset): void
    {
        if (! HourlyBudget::take(self::key($accountId, $forReset), config('rate_limits.two_factor_guesses.per_hour'))) {
            throw new TwoFactorGuessesSpent(RateLimiter::availableIn(self::key($accountId, $forReset)));
        }
    }

    /** The guess was no wrong code after all. */
    public static function giveBack(int $accountId, bool $forReset): void
    {
        Cache::decrement(self::key($accountId, $forReset));
    }

    /** A right code refills both: after a reset the login must work at once. */
    public static function clear(int $accountId): void
    {
        RateLimiter::clear(self::key($accountId, false));
        RateLimiter::clear(self::key($accountId, true));
    }

    private static function key(int $accountId, bool $forReset): string
    {
        return 'two-factor-guess:'.$accountId.($forReset ? ':reset' : '');
    }
}
