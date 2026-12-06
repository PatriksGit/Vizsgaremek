<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindPlayerCountries;
use App\Actions\FindRegistrationsByMonth;
use App\Actions\FindServerStats;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementOverviewResource;
use App\Models\Account;
use App\Models\ManagementAction;

class ManagementOverviewController extends Controller
{
    /**
     * The Management dashboard's numbers: the registered players and how many
     * joined in the last 7 days and per month (at most 12 months), who is online,
     * four server stats (each null when its plugin database cannot be read),
     * where the players come from (countries) and the newest 5 staff log entries.
     */
    public function __invoke(FindPlayerCountries $findPlayerCountries, FindRegistrationsByMonth $findRegistrationsByMonth, FindServerStats $findServerStats): ManagementOverviewResource
    {
        // accounts.created_at is filled by MySQL's local clock, so the bound is written on that clock, not in UTC.
        $weekAgo = now(config('database.connections.global.clock_timezone'))->subDays(7)->toDateTimeString();
        $monthAgo = now(config('database.connections.global.clock_timezone'))->subDays(30)->toDateTimeString();
        $playersTotal = Account::query()->count();

        return new ManagementOverviewResource([
            'players' => [
                'total' => $playersTotal,
                'new_last_7_days' => Account::query()->where('created_at', '>=', $weekAgo)->count(),
                'by_month' => $findRegistrationsByMonth->handle(),
            ],
            'countries' => $findPlayerCountries->handle($playersTotal, $monthAgo),
            'online' => Account::query()->where('active', true)->count(),
            'stats' => $findServerStats->handle(),
            'recent_actions' => ManagementAction::query()->orderByDesc('id')->limit(5)->get(),
        ]);
    }
}
