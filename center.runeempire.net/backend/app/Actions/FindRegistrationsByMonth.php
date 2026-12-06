<?php

namespace App\Actions;

use App\Models\Account;
use Carbon\CarbonImmutable;

class FindRegistrationsByMonth
{
    /**
     * Registrations per month for the Management dashboard's growth chart,
     * oldest month first. The window ends at the current month and starts one
     * empty month before the oldest account, but never more than 11 months
     * before the current one (so at most 12 entries). `total` is the accounts
     * created before the window plus the running sum of `new`. No accounts: [].
     *
     * accounts.created_at is filled by MySQL's local clock, so "now" is read on
     * that clock, not in UTC. Months are always built from startOfMonth(): a
     * subMonth() on day 29-31 would overflow into the wrong month.
     *
     * @return list<array{month: string, new: int, total: int}>
     */
    public function handle(): array
    {
        /** @var array<string, int> $perMonth */
        $perMonth = Account::query()
            ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as registrations")
            ->groupBy('month')
            ->orderBy('month')
            ->pluck('registrations', 'month')
            ->map(fn ($count): int => (int) $count)
            ->all();

        if ($perMonth === []) {
            return [];
        }

        // Month starts are built as plain dates, so no time zone offset can move one past another.
        $nowOnMysqlClock = now(config('database.connections.global.clock_timezone'));
        $current = CarbonImmutable::create($nowOnMysqlClock->year, $nowOnMysqlClock->month, 1);
        $oldest = CarbonImmutable::createFromFormat('!Y-m', (string) array_key_first($perMonth));
        $start = max($oldest->subMonth(), $current->subMonths(11));

        $startKey = $start->format('Y-m');
        $total = 0;
        foreach ($perMonth as $month => $count) {
            if ($month < $startKey) {
                $total += $count;
            }
        }

        $months = [];
        for ($month = $start; $month <= $current; $month = $month->addMonth()) {
            $key = $month->format('Y-m');
            $new = $perMonth[$key] ?? 0;
            $total += $new;
            $months[] = ['month' => $key, 'new' => $new, 'total' => $total];
        }

        return $months;
    }
}
