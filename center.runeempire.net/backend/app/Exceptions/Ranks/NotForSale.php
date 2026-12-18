<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * The rank does not sell (any more) for this duration: its season is over, the
 * duration was taken off sale, or its LuckPerms group may not be sold.
 */
final class NotForSale extends ApiException
{
    public const string CODE = 'ranks.not_for_sale';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('Ez a rang ezzel az időtartammal most nem vásárolható meg.');
    }
}
