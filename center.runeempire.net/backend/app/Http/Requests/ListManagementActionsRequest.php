<?php

namespace App\Http\Requests;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListManagementActionsRequest extends FormRequest
{
    /**
     * Every parameter is optional; an empty one is no filter (the global
     * TrimStrings and ConvertEmptyStringsToNull middleware trim q and turn
     * an empty value into null). q is a text the player, the manager or an
     * old / new value contains; kind one action of the log; player the name
     * of the account whose rows are wanted.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'min:2', 'max:64'],
            'kind' => ['nullable', 'string', Rule::in(ManagementAction::ACTIONS)],
            'player' => ['nullable', 'string', 'regex:'.Account::NAME_PATTERN],
        ];
    }
}
