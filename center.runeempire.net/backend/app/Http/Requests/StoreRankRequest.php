<?php

namespace App\Http\Requests;

use App\Models\Rank;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreRankRequest extends FormRequest
{
    use RankRules;

    /**
     * The group is compared the way LuckPerms names groups (lowercase); the
     * details get LF line breaks.
     */
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('group'))) {
            $this->merge(['group' => Str::lower($this->input('group'))]);
        }

        $this->prepareRankText();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * group is the LuckPerms group the rank sells, fixed after creation; a
     * group of only dots is refused, as browsers resolve such a path segment
     * away. Whether LuckPerms lets it be sold is CreateRank's check (it reads
     * LuckPerms). The GIF is required: no rank goes on sale without one
     * (owner, 2026-11-17); the prefix image is optional.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'group' => ['bail', 'required', 'string', 'regex:/\A[a-z0-9_+.\-]{1,64}\z/', 'not_regex:/\A\.+\z/', Rule::unique(Rank::class, 'group')],
            ...$this->textRules(),
            'gif' => ['required', ...$this->gifRules()],
            'prefix' => ['nullable', ...$this->prefixRules()],
        ];
    }
}
