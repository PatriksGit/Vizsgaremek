<?php

namespace App\Http\Controllers\Auth;

use App\Actions\LogInAccount;
use App\Actions\VerifyRegistration;
use App\Http\Controllers\Controller;
use App\Http\Requests\VerifyMailedCodeRequest;
use App\Http\Resources\AccountResource;
use Illuminate\Http\JsonResponse;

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
    public function __invoke(VerifyMailedCodeRequest $request, VerifyRegistration $verifyRegistration, LogInAccount $logInAccount): JsonResponse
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
            $logInAccount->handle($account, $request);
        }

        return (new AccountResource($account))->response()->setStatusCode(201);
    }
}
