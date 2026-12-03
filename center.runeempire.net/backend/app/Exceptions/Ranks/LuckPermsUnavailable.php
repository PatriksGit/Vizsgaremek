<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;
use Throwable;

/**
 * LuckPerms could not be read while a rank was being created. The caller
 * reports the database error itself and passes it here.
 */
final class LuckPermsUnavailable extends ApiException
{
    public const string CODE = 'ranks.luckperms_unavailable';

    public const int STATUS = 503;

    public function __construct(?Throwable $previous = null)
    {
        parent::__construct('A LuckPerms most nem érhető el, ezért a rang nem hozható létre. Próbáld újra később.', previous: $previous);
    }
}
