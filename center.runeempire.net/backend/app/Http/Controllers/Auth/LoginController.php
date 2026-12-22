<?php

namespace App\Http\Controllers\Auth;

use App\Actions\LogInAccount;
use App\Exceptions\Auth\AccountLocked;
use App\Exceptions\Auth\InvalidCredentials;
use App\Exceptions\Auth\WebsiteOnly;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\AccountResource;
use App\Models\Account;
use App\Support\LoginFailures;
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
    public function __invoke(LoginRequest $request, LogInAccount $logInAccount): JsonResponse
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

        $guard = Auth::guard('web');
        if (! $guard->validate($credentials)) {
            throw new InvalidCredentials;
        }

        // The right password, so no failed login, whatever comes below.
        LoginFailures::clear($username);
        /** @var Account $account */
        $account = $guard->getLastAttempted();

        if (! $account->canUseWebsite()) {
            throw new AccountLocked;
        }

        if ($account->twofa_enabled) {
            TwoFactorLogin::start($request->session(), $account);

            return response()->json(['data' => ['two_factor_required' => true]], 202);
        }

        $logInAccount->handle($account, $request);

        return (new AccountResource($account))->response();
    }
}
