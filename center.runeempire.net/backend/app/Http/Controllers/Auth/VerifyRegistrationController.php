<?php

namespace App\Http\Controllers\Auth;

use App\Actions\RecordAccountCountry;
use App\Actions\VerifyRegistration;
use App\Http\Controllers\Controller;
use App\Http\Requests\VerifyRegistrationRequest;
use App\Http\Resources\AccountResource;
use App\Support\PasswordResetPermission;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class VerifyRegistrationController extends Controller
{
    /**
     * Redeem the emailed code, create the account and, from the website, log the player in.
     *
     * The login happens only after the account transaction has committed, and
     * only for website requests (which carry a session). The session's owner
     * token is only read here, never created: a browser that has none did not
     * start a registration.
     */
    public function __invoke(VerifyRegistrationRequest $request, VerifyRegistration $verifyRegistration, RecordAccountCountry $recordCountry): JsonResponse
    {
        $ownerToken = $request->hasSession() ? $request->session()->get('registration_owner') : null;

        $account = $verifyRegistration->handle(
            $request->validated('email'),
            $request->validated('code'),
            is_string($ownerToken) ? $ownerToken : null,
        );

        // The database fills created_at on insert; read it back for the answer.
        $account->refresh();

        if ($request->hasSession()) {
            // Like the logins: a reset permission open in this browser ends here.
            PasswordResetPermission::forget($request->session());
            Auth::guard('web')->login($account);
            $request->session()->regenerate();

            // Best effort: a failure never breaks a login.
            rescue(fn () => $recordCountry->handle($account, $request), report: true);
        }

        return (new AccountResource($account))->response()->setStatusCode(201);
    }
}
