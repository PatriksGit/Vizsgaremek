<?php

namespace App\Exceptions\Management;

use App\Exceptions\ApiException;

/**
 * A staff debit larger than the player's rune balance (or a player without a
 * balance row): RunePoints never lets a balance go below 0.
 */
final class NotEnoughRunes extends ApiException
{
    public const string CODE = 'management.not_enough_runes';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('Nincs ennyi rúnája.');
    }
}
