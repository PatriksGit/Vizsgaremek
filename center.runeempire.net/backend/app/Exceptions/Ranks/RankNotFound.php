<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * No rank is sold under this LuckPerms group.
 */
final class RankNotFound extends ApiException
{
    public const string CODE = 'ranks.not_found';

    public const int STATUS = 404;

    public function __construct()
    {
        parent::__construct('Nincs ilyen rang.');
    }
}
