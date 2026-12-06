<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * The country of one account (ISO 3166-1 alpha-2, upper case), in the
 * website's own database (Center). Written by RecordAccountCountry.
 *
 * @property int $account_id
 * @property string $country
 */
class AccountCountry extends Model
{
    protected $table = 'account_countries';

    protected $primaryKey = 'account_id';

    public $incrementing = false;

    public $timestamps = false;
}
