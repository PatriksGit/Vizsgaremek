<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class ListManagementPlayersRequest extends FormRequest
{
    /**
     * The kinds of text the search box is tried as: the start of a name (as on
     * the Játékosok page), of an IP address, or of an e-mail address. A text
     * is tried as every kind whose pattern it matches. The e-mail start is
     * ASCII only like Account::EMAIL_PATTERN: under MySQL's accent-insensitive
     * collation "pátrik" would also find "patrik".
     */
    public const array KINDS = [
        'name' => '/\A[A-Za-z0-9_]{2,16}\z/',
        'ip' => '/\A[0-9A-Fa-f.:]{2,45}\z/',
        'email' => '/\A[\x21-\x7E]{2,255}\z/',
    ];

    /**
     * Get the validation rules that apply to the request.
     *
     * Every parameter is optional; an empty one is no filter (the global
     * TrimStrings and ConvertEmptyStringsToNull middleware trim q and turn
     * an empty value into null). q is the start of a name, last IP or
     * e-mail; rang a LuckPerms group (it takes any name up to 36 characters
     * without a space), or `default` for the players without a group; 2fa
     * `be` / `ki`; allapot `online` / `offline` (in game now or not) or
     * `zarolva` (locked);
     * oldal the page, from 1.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'regex:'.self::KINDS['email']],
            'rang' => ['nullable', 'string', 'regex:/\A\S{1,36}\z/u'],
            '2fa' => ['nullable', 'string', 'in:be,ki'],
            'allapot' => ['nullable', 'string', 'in:online,offline,zarolva'],
            'oldal' => ['nullable', 'integer', 'min:1', 'max:100000'],
        ];
    }
}
