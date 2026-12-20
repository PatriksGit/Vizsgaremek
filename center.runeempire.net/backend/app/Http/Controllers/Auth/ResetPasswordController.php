<?php

namespace App\Http\Controllers\Auth;

use App\Actions\CheckTwoFactorCode;
use App\Exceptions\Auth\ResetExpired;
use App\Exceptions\Auth\WebsiteOnly;
use App\Http\Controllers\Controller;
use App\Http\Requests\ResetPasswordRequest;
use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Support\LoginFailures;
use App\Support\PasswordResetPermission;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class ResetPasswordController extends Controller
{
    /**
     * Forgotten password, step 3: set the new password for the account whose
     * code this browser session verified, and use the permission up. A 2FA
     * account must also give its authenticator code.
     *
     * Every session of the account ends on its next request (Sanctum compares
     * the password hash). This browser is a guest here: verifying the code
     * ended its login. The answer gives the name, so the login form can be
     * filled.
     */
    public function __invoke(ResetPasswordRequest $request, CheckTwoFactorCode $checkTwoFactorCode): JsonResponse
    {
        if (! $request->hasSession()) {
            throw WebsiteOnly::passwordReset();
        }

        $accountId = PasswordResetPermission::accountId($request->session());
        $account = $accountId === null ? null : Account::find($accountId);

        // The e-mail may have been changed by staff since the code was verified.
        if ($account === null || ! PasswordResetPermission::matches($request->session(), $account)) {
            throw new ResetExpired;
        }

        // The e-mail alone must not get past 2FA: the authenticator code too,
        // before anything changes. A refusal keeps the permission for a retry.
        if ($account->twofa_enabled) {
            $code = $request->validated('two_factor_code')
                ?? throw ValidationException::withMessages(['two_factor_code' => 'Add meg a hitelesítő alkalmazásban látható kódot.']);
            $checkTwoFactorCode->handle($account, $code, 'two_factor_code', forReset: true);
        }

        // A code mailed since this one was verified must not undo the reset.
        PasswordResetCode::query()->where('account_id', $account->id)->delete();
        $account->update(['password_hash' => Hash::make($request->validated('password'))]);
        PasswordResetPermission::forget($request->session());
        // The way back in when someone used up the name's failed logins: the new password works at once.
        LoginFailures::clear($account->username);

        // destroy: the old session record still holds the permission.
        $request->session()->regenerate(destroy: true);

        return response()->json(['data' => ['username' => $account->display_name]]);
    }
}
