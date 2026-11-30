<?php

namespace App\Http\Requests;

use App\Models\Account;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Switching 2FA on: the account's current password and a code from the app
 * (review 2026-11-30, K-A2-1: an open or stolen session must not switch 2FA on
 * with someone else's phone, which would lock the player out of the game and
 * the website until staff step in).
 */
class EnableTwoFactorRequest extends FormRequest
{
    /**
     * A wrong password is the only answer: the code is not looked at, so the
     * request neither uses up the code's time step nor drops the setup's secret.
     *
     * @var bool
     */
    protected $stopOnFirstFailure = true;

    /**
     * The password first, with the password change's rule and message; bail
     * keeps a non-string away from the hash check. The code must be a string: a
     * JSON number would lose leading zeros.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'current_password' => ['bail', 'required', 'string', 'max:'.Account::PASSWORD_INPUT_MAX_LENGTH, 'current_password:web'],
            'code' => ['required', 'string', 'regex:/\A\d{6}\z/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'current_password.current_password' => ChangePasswordRequest::WRONG_PASSWORD,
        ];
    }
}
