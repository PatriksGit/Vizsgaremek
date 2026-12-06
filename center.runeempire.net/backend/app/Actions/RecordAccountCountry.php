<?php

namespace App\Actions;

use App\Models\Account;
use App\Models\AccountCountry;
use Illuminate\Http\Request;

class RecordAccountCountry
{
    /**
     * Remember the country Cloudflare saw the account come from (CF-IPCountry).
     * Only a real two-letter code is stored: XX (unknown), T1 (Tor) and
     * anything else is ignored. The first country stays.
     */
    public function handle(Account $account, Request $request): void
    {
        $country = strtoupper((string) $request->header('CF-IPCountry'));

        if ($country === 'XX' || preg_match('/\A[A-Z]{2}\z/', $country) !== 1) {
            return;
        }

        AccountCountry::query()->insertOrIgnore([
            'account_id' => $account->id,
            'country' => $country,
        ]);
    }
}
