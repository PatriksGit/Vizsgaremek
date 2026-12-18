<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * The player's rune balance is smaller than the rank's price: nothing was taken.
 */
final class NotEnoughRunes extends ApiException
{
    public const string CODE = 'ranks.not_enough_runes';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('Nincs elég rúnád ehhez a ranghoz.');
    }
}
