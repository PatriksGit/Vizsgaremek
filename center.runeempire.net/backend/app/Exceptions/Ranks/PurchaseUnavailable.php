<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;
use Throwable;

/**
 * A database the purchase needs (LuckPerms, RunePoints, RuneWeb) failed. The
 * caller reports the database error itself and passes it here. The outcome may
 * be unknown (a lost commit answer), so the text claims nothing about the runes;
 * sending the same purchase id again is safe.
 */
final class PurchaseUnavailable extends ApiException
{
    public const string CODE = 'ranks.purchase_unavailable';

    public const int STATUS = 503;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A vásárlás most nem érhető el, próbáld újra később.', previous: $previous);
    }
}
