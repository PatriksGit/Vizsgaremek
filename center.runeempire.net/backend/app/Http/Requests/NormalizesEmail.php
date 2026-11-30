<?php

namespace App\Http\Requests;

use App\Models\Account;

/**
 * For the requests that take an e-mail address: it is validated (Account::EMAIL_RULES)
 * and looked up or stored trimmed and lowercased, the way registration stores it.
 */
trait NormalizesEmail
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => Account::normalizeEmail($this->input('email'))]);
        }
    }
}
