<?php

namespace App\Http\Requests;

use App\Models\Account;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class VerifyPasswordResetCodeRequest extends FormRequest
{
    use NormalizesEmail;

    /**
     * Get the validation rules that apply to the request.
     *
     * The code must be a string: a JSON number would lose leading zeros.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $length = config('auth.registration_code.length');

        return [
            'email' => Account::EMAIL_RULES,
            'code' => ['required', 'string', 'regex:/\A\d{'.$length.'}\z/'],
        ];
    }
}
