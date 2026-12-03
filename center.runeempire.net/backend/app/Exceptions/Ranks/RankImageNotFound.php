<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * No uploaded rank image has this file name.
 */
final class RankImageNotFound extends ApiException
{
    public const string CODE = 'ranks.image_not_found';

    public const int STATUS = 404;

    public function __construct()
    {
        parent::__construct('Nincs ilyen kép.');
    }
}
