<?php

namespace App\Exceptions\Runes;

use App\Exceptions\ApiException;
use Throwable;

/**
 * One of the two balances was held by a game server past the 1 s lock wait:
 * the transfer was rolled back and may be sent again.
 */
final class TransferBusy extends ApiException
{
    public const string CODE = 'runes.transfer_busy';

    public const int STATUS = 409;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A rúnák most foglaltak, próbáld újra pár másodperc múlva.', previous: $previous);
    }
}
