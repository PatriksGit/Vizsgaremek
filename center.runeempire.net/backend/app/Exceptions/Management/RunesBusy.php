<?php

namespace App\Exceptions\Management;

use App\Exceptions\ApiException;
use Throwable;

/**
 * A staff rune change met a RunePoints row another transaction (a game
 * server's) held past the 1 s lock wait, or in a deadlock: MySQL refused it
 * and the change was rolled back, so nothing changed and the same change may
 * simply be sent again.
 */
final class RunesBusy extends ApiException
{
    public const string CODE = 'management.runes_busy';

    public const int STATUS = 409;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A rúnák most foglaltak, próbáld újra pár másodperc múlva.', previous: $previous);
    }
}
