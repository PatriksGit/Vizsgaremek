<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * The player holds the rank for good: a timed purchase would change nothing
 * (RuneWeb leaves a permanent rank alone), so it is not sold to them.
 */
final class AlreadyPermanent extends ApiException
{
    public const string CODE = 'ranks.already_permanent';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('Ez a rang már örökre a tiéd.');
    }
}
