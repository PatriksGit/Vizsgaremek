<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class RankPrefixRequest extends FormRequest
{
    use RankRules;

    /**
     * Get the validation rules that apply to the request.
     *
     * A new prefix image for an existing rank (multipart), with the same
     * rules as at creation. Removing it is its own route without a body.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'prefix' => ['required', ...$this->prefixRules()],
        ];
    }
}
