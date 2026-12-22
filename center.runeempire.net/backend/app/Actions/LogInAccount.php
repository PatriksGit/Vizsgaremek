<?php

namespace App\Actions;

use App\Models\Account;
use App\Support\PasswordResetPermission;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Log an account in on this browser's session, once everything it had to prove is proven: the login, its 2FA step
 * and a verified registration all end here.
 */
class LogInAccount
{
    public function __construct(private readonly RecordAccountCountry $recordCountry) {}

    public function handle(Account $account, Request $request): void
    {
        // Whoever remembered the password after all: the reset's permission ends here.
        PasswordResetPermission::forget($request->session());
        // The guard gives the session a new id and deletes the old one.
        Auth::guard('web')->login($account);

        // Best effort: a failure never breaks a login.
        rescue(fn () => $this->recordCountry->handle($account, $request), report: true);
    }
}
