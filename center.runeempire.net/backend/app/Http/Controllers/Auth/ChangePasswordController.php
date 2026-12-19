<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\ChangePasswordRequest;
use App\Models\PasswordResetCode;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;

class ChangePasswordController extends Controller
{
    /**
     * Change the logged-in player's password in Auth.accounts.
     *
     * Hashed here, not by the model's cast: the cast keeps anything that looks
     * like a hash, so a password shaped like one would be stored verbatim.
     * This browser stays logged in under a new session id (Sanctum stores the
     * new hash in it after the request), so a stolen copy of the old session
     * cookie stops working too; every other session is logged out on its
     * next request.
     */
    public function __invoke(ChangePasswordRequest $request): Response
    {
        // A code mailed before the change must not undo it.
        PasswordResetCode::query()->where('account_id', $request->user()->id)->delete();
        $request->user()->update(['password_hash' => Hash::make($request->validated('password'))]);
        $request->session()->regenerate(destroy: true);

        return response()->noContent();
    }
}
