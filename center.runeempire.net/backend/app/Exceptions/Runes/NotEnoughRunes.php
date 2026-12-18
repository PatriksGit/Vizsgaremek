<?php

namespace App\Exceptions\Runes;

use App\Exceptions\ApiException;

/**
 * The player wants to send more runes than they have: nothing was moved.
 */
final class NotEnoughRunes extends ApiException
{
    public const string CODE = 'runes.not_enough';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('Nincs ennyi rúnád.');
    }
}
