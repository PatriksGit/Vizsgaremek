<?php

namespace App\Http\Controllers\Auth;

use App\Actions\RecordAccountCountry;
use App\Exceptions\Auth\AccountLocked;
use App\Exceptions\Auth\InvalidCredentials;
use App\Exceptions\Auth\WebsiteOnly;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\AccountResource;
use App\Models\Account;
use App\Support\LoginFailures;
use App\Support\PasswordResetPermission;
use App\Support\TwoFactorLogin;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class LoginController extends Controller
{
    /**
     * Log a player in with a Redis-backed session.
     *
     * Only website requests (Sanctum stateful origins) carry a session; anything
     * else is refused instead of failing on a missing session store.
     *
     * A locked account is refused only after its password checked out, so
     * the reason is never shown to someone guessing. Wrong passwords count
     * against the name, from every IP (App\Support\LoginFailures). A 2FA account is not
     * logged in by its password: 202 asks for the authenticator code, which
     * this browser session gives to LoginTwoFactorController.
     */
    public function __invoke(LoginRequest $request, RecordAccountCountry $recordCountry): JsonResponse
    {
        if (! $request->hasSession()) {
            throw WebsiteOnly::login();
        }

        $username = Account::usernameFor($request->validated('username'));
        // Before the password is looked at: a name out of failed logins is not checked at all.
        LoginFailures::take($username);

        $credentials = [
            'username' => $username,
            'password' => $request->validated('password'),
        ];

        $refusal = null;
        $needsCode = null;
        $loggedIn = Auth::guard('web')->attemptWhen($credentials, function (Account $account) use (&$refusal, &$needsCode): bool {
            if (! $account->canUseWebsite()) {
                $refusal = new AccountLocked;
            } elseif ($account->twofa_enabled) {
                $needsCode = $account;
            }

            return $refusal === null && $needsCode === null;
        });

        // Only a wrong password (or an unknown name) is a failed login; a locked
        // account or a 2FA account gave the right one.
        if (! $loggedIn && $refusal === null && $needsCode === null) {
            throw new InvalidCredentials;
        }

        LoginFailures::clear($username);

        if ($needsCode !== null) {
            TwoFactorLogin::start($request->session(), $needsCode);

            return response()->json(['data' => ['two_factor_required' => true]], 202);
        }

        if ($refusal !== null) {
            throw $refusal;
        }

        // Whoever remembered the password after all: the reset's permission ends here.
        PasswordResetPermission::forget($request->session());
        $request->session()->regenerate();

        $account = Auth::guard('web')->user();
        // Best effort: a failure never breaks a login.
        rescue(fn () => $recordCountry->handle($account, $request), report: true);

        return (new AccountResource($account))->response();
    }
}
