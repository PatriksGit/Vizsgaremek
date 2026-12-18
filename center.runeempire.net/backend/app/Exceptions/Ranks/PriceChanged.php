<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * The price is not the one the player agreed to: staff changed it meanwhile.
 */
final class PriceChanged extends ApiException
{
    public const string CODE = 'ranks.price_changed';

    public const int STATUS = 409;

    public function __construct()
    {
        parent::__construct('A rang ára közben megváltozott. Nézd meg az új árat, és döntsd el újra.');
    }
}
