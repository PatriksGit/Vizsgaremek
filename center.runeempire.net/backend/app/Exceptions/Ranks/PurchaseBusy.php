<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;
use Throwable;

/**
 * The player's rune balance was held by a game server past the 1 s lock wait:
 * the purchase was rolled back and may be sent again.
 */
final class PurchaseBusy extends ApiException
{
    public const string CODE = 'ranks.purchase_busy';

    public const int STATUS = 409;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A rúnáid most foglaltak, próbáld újra pár másodperc múlva.', previous: $previous);
    }
}
