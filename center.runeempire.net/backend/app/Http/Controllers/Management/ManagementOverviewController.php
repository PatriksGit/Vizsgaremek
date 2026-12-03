<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindGroupHolders;
use App\Actions\FindManagementAccounts;
use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementOverviewResource;
use App\Models\Account;
use App\Models\ManagementAction;

class ManagementOverviewController extends Controller
{
    /**
     * The Management dashboard's numbers: the registered players and how many
     * joined in the last 7 days, who is online, the shop's ranks with their
     * holders, the management accounts without 2FA and the newest 5 staff log
     * entries. Each LuckPerms part runs in rescue() (the error is still
     * reported), so an unreadable LuckPerms empties only its own parts.
     */
    public function __invoke(FindShopRanks $findShopRanks, FindGroupHolders $findGroupHolders, FindManagementAccounts $findManagementAccounts): ManagementOverviewResource
    {
        // accounts.created_at is filled by MySQL's local clock, so the bound is written on that clock, not in UTC.
        $weekAgo = now(config('database.connections.global.clock_timezone'))->subDays(7)->toDateTimeString();
        // forManagement() rescues its own holder counts.
        $ranks = $findShopRanks->forManagement();

        return new ManagementOverviewResource([
            'players' => [
                'total' => Account::query()->count(),
                'new_last_7_days' => Account::query()->where('created_at', '>=', $weekAgo)->count(),
            ],
            'online' => Account::query()->where('active', true)->count(),
            'ranks' => $ranks,
            'holders_total' => rescue(fn (): int => $findGroupHolders->total($ranks->pluck('group')->all()), null, report: true),
            'managers_without_two_factor' => rescue(fn (): array => $findManagementAccounts->handle()
                ->reject(fn (Account $account): bool => $account->twofa_enabled)
                ->pluck('display_name')
                ->values()
                ->all(), [], report: true),
            'recent_actions' => ManagementAction::query()->orderByDesc('id')->limit(5)->get(),
        ]);
    }
}
