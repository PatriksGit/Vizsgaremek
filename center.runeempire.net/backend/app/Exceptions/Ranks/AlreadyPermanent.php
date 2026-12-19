<?php

namespace App\Exceptions\Ranks;

use App\Exceptions\ApiException;

/**
 * The player has the rank for good, or has bought it for good and the game has
 * not given it yet: another purchase would change nothing (RuneWeb leaves a
 * permanent rank alone), so it is not sold to them.
 */
final class AlreadyPermanent extends ApiException
{
    public const string CODE = 'ranks.already_permanent';

    public const int STATUS = 409;

    public function __construct(bool $onItsWay = false)
    {
        parent::__construct($onItsWay ? 'Ezt a rangot már megvetted örökre, hamarosan megkapod.' : 'Ez a rang már örökre a tiéd.');
    }
}
