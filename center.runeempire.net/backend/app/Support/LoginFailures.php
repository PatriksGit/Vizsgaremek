<?php

namespace App\Support;

use App\Exceptions\Auth\LoginFailuresSpent;
use App\Models\Account;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The failed website logins an account name may have in an hour, from all IPs
 * together (owner, 2026-11-30: as OWASP recommends; the Authentication Cheat
 * Sheet: "The counter of failed logins should be associated with the account
 * itself, rather than the source IP address"; NIST SP 800-63B-4 caps it at 100).
 * The per-IP limits alone let a botnet try one player's password from every address.
 *
 * Only a wrong password counts. The cost (the review's proposal, for the owner to
 * confirm, like the 30 an hour): anyone can keep a known name out of the website
 * login for up to an hour (not out of the game: RuneAuth's /login is its own). The
 * password reset is the way back in (OWASP: "allow the use of the forgotten
 * password functionality"): a reset refills the budget, and so does a right
 * password while it lasts.
 */
class LoginFailures
{
    private const DECAY_SECONDS = 3600;

    /**
     * Refuse when the name has used up its failed logins.
     *
     * @throws LoginFailuresSpent
     */
    public static function ensureLeft(string $username): void
    {
        if (RateLimiter::tooManyAttempts(self::key($username), config('rate_limits.login_failures.per_hour'))) {
            throw new LoginFailuresSpent(RateLimiter::availableIn(self::key($username)));
        }
    }

    public static function count(string $username): void
    {
        RateLimiter::hit(self::key($username), self::DECAY_SECONDS);
    }

    public static function clear(string $username): void
    {
        RateLimiter::clear(self::key($username));
    }

    /**
     * By the lowercase name accounts are looked up by: PatrikT and patrikt share one budget.
     */
    private static function key(string $username): string
    {
        return 'login-failure:'.Account::usernameFor($username);
    }
}
