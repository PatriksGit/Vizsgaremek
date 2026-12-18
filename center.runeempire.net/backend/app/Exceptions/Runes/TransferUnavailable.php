<?php

namespace App\Exceptions\Runes;

use App\Exceptions\ApiException;
use Throwable;

/**
 * RunePoints' database failed during a transfer. The caller reports the
 * database error itself and passes it here. The outcome may be unknown (a lost
 * commit answer), so the text claims nothing about the runes; sending the same
 * transfer id again is safe.
 */
final class TransferUnavailable extends ApiException
{
    public const string CODE = 'runes.transfer_unavailable';

    public const int STATUS = 503;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('Az átutalás most nem érhető el, próbáld újra később.', previous: $previous);
    }
}
