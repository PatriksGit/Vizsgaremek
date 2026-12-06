<?php

namespace App\Actions;

use App\Support\PluginDatabase;

class FindServerStats
{
    /**
     * Four server-wide numbers for the Management dashboard. Each one is read
     * on its own in rescue() (the error is still reported), so an unreadable
     * plugin database empties only its own stat (null).
     *
     * RuneActivity writes last_seen_at as CURRENT_TIMESTAMP, so the 30-day bound
     * is on MySQL's clock, not UTC and not the plugin's own timezone setting.
     * A ban is in force when active and permanent or not yet run out, like
     * FindActivePunishment.
     *
     * @return array{active_last_30_days: int|null, playtime_seconds: int|null, bans_active: int|null, runes_total: int|null}
     */
    public function handle(): array
    {
        $monthAgo = now(config('database.connections.global.clock_timezone'))->subDays(30)->toDateTimeString();

        return [
            'active_last_30_days' => rescue(fn (): int => PluginDatabase::table('runeactivity', 'players')->where('last_seen_at', '>=', $monthAgo)->count(), null, report: true),
            'playtime_seconds' => rescue(fn (): int => (int) PluginDatabase::table('runeactivity', 'players')->sum('total_seconds'), null, report: true),
            'bans_active' => rescue(fn (): int => PluginDatabase::table('litebans', 'litebans_bans')
                ->whereRaw('active = 1')
                ->where(fn ($query) => $query->where('until', '<=', 0)->orWhere('until', '>', now()->getTimestampMs()))
                ->count(), null, report: true),
            'runes_total' => rescue(fn (): int => (int) PluginDatabase::table('runepoints', 'balances')->sum('points'), null, report: true),
        ];
    }
}
