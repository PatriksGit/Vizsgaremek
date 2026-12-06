<?php

namespace App\Actions;

use App\Models\Account;
use App\Models\AccountCountry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

class FindPlayerCountries
{
    /**
     * The Management dashboard's players-by-country numbers. The countries live
     * in Center and the accounts in Auth (another server), so the two are never
     * joined: the recent account ids are read first and counted in Center.
     * Accounts without a stored country (registered before the feature, or
     * Cloudflare could not tell) are the "unknown" rest.
     *
     * @param  int  $playersTotal  every account
     * @param  string  $monthAgo  the 30-day bound on the global clock, like the week bound
     * @return array{known: list<array{code: string, count: int}>, unknown: int, last_30_days: array{registrations: int, top: string|null}}
     */
    public function handle(int $playersTotal, string $monthAgo): array
    {
        $known = $this->counted(AccountCountry::query())
            ->map(fn (AccountCountry $row): array => ['code' => $row->country, 'count' => (int) $row->getAttribute('total')])
            ->values();

        $recentIds = Account::query()->where('created_at', '>=', $monthAgo)->pluck('id');
        // Auth's ids are integers, so they are inlined (cast to int) instead of one bound placeholder each.
        $top = $this->counted(AccountCountry::query()->whereIntegerInRaw('account_id', $recentIds))->first();

        return [
            'known' => $known->all(),
            // Countries of accounts that no longer exist could push the sum past the total.
            'unknown' => max(0, $playersTotal - $known->sum('count')),
            'last_30_days' => [
                'registrations' => $recentIds->count(),
                'top' => $top?->country,
            ],
        ];
    }

    /**
     * @param  Builder<AccountCountry>  $query
     * @return Collection<int, AccountCountry>
     */
    private function counted($query)
    {
        return $query->selectRaw('country, COUNT(*) as total')
            ->groupBy('country')
            ->orderByDesc('total')
            ->orderBy('country')
            ->get();
    }
}
