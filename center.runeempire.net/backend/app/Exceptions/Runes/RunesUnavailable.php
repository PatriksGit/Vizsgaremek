<?php

namespace App\Exceptions\Runes;

use App\Exceptions\ApiException;
use Throwable;

/**
 * RunePoints could not be read. The caller reports the database error itself and
 * passes it here.
 */
final class RunesUnavailable extends ApiException
{
    public const string CODE = 'runes.unavailable';

    public const int STATUS = 503;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A rúnáid most nem érhetők el.', previous: $previous);
    }
}
