<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class UpdateRankRequest extends FormRequest
{
    use RankRules;

    /**
     * The details get LF line breaks, as when the rank was created.
     */
    protected function prepareForValidation(): void
    {
        $this->prepareRankText();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * The season and colour keys must be present (null = year-round, null =
     * the LuckPerms colour): a PUT without one would silently clear it. The group, order and images
     * are not editable here and are ignored.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $rules = $this->textRules();
        array_splice($rules['season_ends_on'], 1, 0, 'present');
        array_unshift($rules['color'], 'present');

        return $rules;
    }
}
