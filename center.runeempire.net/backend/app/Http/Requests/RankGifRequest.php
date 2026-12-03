<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class RankGifRequest extends FormRequest
{
    use RankRules;

    /**
     * Get the validation rules that apply to the request.
     *
     * A new banner GIF for an existing rank (multipart), with the same rules
     * as at creation.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'gif' => ['required', ...$this->gifRules()],
        ];
    }
}
