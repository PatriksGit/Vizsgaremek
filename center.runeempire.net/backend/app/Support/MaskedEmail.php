<?php

namespace App\Support;

/**
 * An e-mail address as the players table shows it: enough for staff to
 * recognise it, never the whole address (that is only on the player page).
 */
class MaskedEmail
{
    /**
     * What stands in for the hidden part of the address.
     */
    private const string DOTS = '•••••';

    /**
     * The first two characters of the local part, the dots, then @domain
     * (claudeteszt@example.com -> cl•••••@example.com). No address stays
     * null; a value without an @ shows only the dots.
     */
    public static function of(?string $email): ?string
    {
        if ($email === null) {
            return null;
        }

        // The last @: a quoted local part may hold one, a domain never does.
        $at = strrpos($email, '@');
        if ($at === false) {
            return self::DOTS;
        }

        return mb_substr(substr($email, 0, $at), 0, 2).self::DOTS.substr($email, $at);
    }
}
