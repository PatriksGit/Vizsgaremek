<?php

namespace App\Http\Controllers\Auth;

use App\Actions\CheckTwoFactorCode;
use App\Exceptions\Auth\TwoFactorExpired;
use App\Exceptions\TwoFactor\TwoFactorAlreadyEnabled;
use App\Http\Controllers\Controller;
use App\Http\Requests\EnableTwoFactorRequest;
use App\Models\Account;
use App\Support\Totp;
use App\Support\TwoFactorSecret;
use App\Support\TwoFactorSetup;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

class EnableTwoFactorController extends Controller
{
    /**
     * Switching 2FA on, step 2: the current password (checked by the request)
     * and a code from the app, which proves it has this session's secret; then
     * the secret is saved encrypted (the RuneAuth contract) and 2FA is on, both
     * in one UPDATE, so RuneAuth never sees twofa_enabled without its secret.
     * The session stays logged in.
     */
    public function __invoke(EnableTwoFactorRequest $request): Response
    {
        /** @var Account $account */
        $account = $request->user();

        if ($account->twofa_enabled) {
            throw new TwoFactorAlreadyEnabled;
        }

        $secret = TwoFactorSetup::secret($request->session()) ?? throw TwoFactorExpired::setup();

        // Checked against the new secret, not CheckTwoFactorCode: there is no
        // saved secret yet, and guessing here gains nothing (the player is
        // logged in already), so the endpoint's throttle is enough.
        $step = Totp::match($secret, $request->validated('code'), now()->getTimestamp())
            ?? throw ValidationException::withMessages(['code' => CheckTwoFactorCode::WRONG_CODE]);
        // A code works once, this one too: it must not log in again a moment later.
        CheckTwoFactorCode::markUsed($account->id, $step);

        // Not fillable on purpose: only this controller and the disable one write these columns.
        $account->forceFill([
            'twofa_secret' => TwoFactorSecret::seal($secret, $account->uuid),
            'twofa_enabled' => true,
        ])->save();
        TwoFactorSetup::forget($request->session());

        return response()->noContent();
    }
}
