<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class BuyRankRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * `days` null buys a permanent rank; the key must be there, so a body that
     * only forgot it never does.
     *
     * `price` is what the player saw and agreed to; the server only compares
     * it with its own. `purchase_id` is a fresh UUID per purchase popup; a
     * request sent again keeps it, so it is never charged twice.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'days' => ['present', 'nullable', 'integer', 'min:1', 'max:365'],
            'price' => ['required', 'integer', 'min:1'],
            'purchase_id' => ['required', 'string', 'uuid'],
        ];
    }

    /** The days asked for; null = for good (integer() would make it 0). */
    public function days(): ?int
    {
        return $this->input('days') === null ? null : $this->integer('days');
    }

    /** The id in the one form it is stored in (lower case, as the plugins write theirs). */
    public function purchaseId(): string
    {
        return $this->string('purchase_id')->lower()->value();
    }
}
