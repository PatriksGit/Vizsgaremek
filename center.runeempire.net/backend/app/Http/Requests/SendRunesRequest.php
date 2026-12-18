<?php

namespace App\Http\Requests;

use App\Models\Account;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class SendRunesRequest extends FormRequest
{
    /**
     * RunePoints counts an amount in a Java int; this stays well inside it.
     * The real limit is the player's own balance.
     */
    public const int MAX_AMOUNT = 1_000_000_000;

    /**
     * Get the validation rules that apply to the request.
     *
     * `transfer_id` is a fresh UUID per transfer; a request sent again keeps
     * it, so the runes are never sent twice.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'recipient' => ['bail', 'required', 'string', 'regex:'.Account::NAME_PATTERN],
            'amount' => ['bail', 'required', 'integer', 'min:1', 'max:'.self::MAX_AMOUNT],
            'transfer_id' => ['required', 'string', 'uuid'],
        ];
    }

    /** The id in the one form it is stored in (lower case, as the plugins write theirs). */
    public function transferId(): string
    {
        return $this->string('transfer_id')->lower()->value();
    }
}
