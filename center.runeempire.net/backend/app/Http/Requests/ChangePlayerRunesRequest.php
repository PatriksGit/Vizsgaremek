<?php

namespace App\Http\Requests;

use App\Actions\ChangeAccountRunes;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ChangePlayerRunesRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * A credit or a debit, never an absolute value (RunePoints' contract); the
     * reason goes into the Napló. The request middleware trims the reason, so
     * one of only spaces is missing.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'change' => ['required', 'string', Rule::in([ChangeAccountRunes::CREDIT, ChangeAccountRunes::DEBIT])],
            'amount' => ['required', 'integer', 'min:1', 'max:1000000'],
            'reason' => ['required', 'string', 'max:200'],
        ];
    }

    /**
     * The staff's own limit, so not in lang/: a transfer's `amount` has another one.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['amount' => '1 és 1 000 000 közötti egész szám kell.'];
    }
}
