<?php

namespace App\Exceptions\Auth;

use App\Exceptions\ApiException;

/**
 * The account had too many failed website logins in the hour (App\Support\LoginFailures):
 * no password is checked for it until the budget refills, from any IP. The
 * password reset still works and refills it at once.
 */
final class LoginFailuresSpent extends ApiException
{
    public const string CODE = 'auth.login_failures_spent';

    public const int STATUS = 429;

    public function __construct(int $retryAfterSeconds)
    {
        parent::__construct(
            'Ehhez a fiókhoz túl sok sikertelen belépés érkezett. Próbáld újra később, vagy állíts be új jelszót az „Elfelejtett jelszó” résznél.',
            ['Retry-After' => $retryAfterSeconds],
        );
    }
}
