<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\ChangePasswordRequest;
use App\Models\PasswordResetCode;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

class ChangePasswordController extends Controller
{
    /**
     * Change the logged-in player's password in Auth.accounts.
     *
     * This browser stays logged in under a new session id (Sanctum stores the
     * new hash in it after the request), so a stolen copy of the old session
     * cookie stops working too; every other session is logged out on its
     * next request. When the password changed since the request's check, the
     * typed one is not the current one any more: the same answer as a wrong one.
     */
    public function __invoke(ChangePasswordRequest $request): Response
    {
        // A code mailed before the change must not undo it.
        PasswordResetCode::query()->where('account_id', $request->user()->id)->delete();
        if (! $request->user()->replacePassword($request->validated('password'))) {
            throw ValidationException::withMessages(['current_password' => ChangePasswordRequest::WRONG_PASSWORD]);
        }

        $request->session()->regenerate(destroy: true);

        return response()->noContent();
    }
}
