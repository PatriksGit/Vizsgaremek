<?php

namespace App\Actions;

use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;

class FindPunishments
{
    private const int LIMIT = 10;

    /**
     * The account's LiteBans bans and mutes (by its own uuid) for the player
     * page: those in force first, then the newest first, at most LIMIT over
     * both tables. In force is FindActivePunishment's rule: not lifted
     * (active) and not run out; LiteBans keeps times in milliseconds and
     * marks a permanent one with an end of 0 or less (its `until` is null
     * here). A punishment given by the console is 'Konzol'.
     *
     * @return list<array{kind: 'ban'|'mute', active: bool, reason: string, issued_by: string, issued_at: string, until: string|null}>
     */
    public function handle(Account $account): array
    {
        $found = [];

        foreach (['ban' => 'litebans_bans', 'mute' => 'litebans_mutes'] as $kind => $table) {
            // Each table gives its own best LIMIT: the best LIMIT over both lie among them.
            $rows = PluginDatabase::table('litebans', $table)
                ->where('uuid', $account->uuid)
                // `active` is a BIT(1) column: compared as a number, not as a bound string.
                ->selectRaw('time, `until`, reason, banned_by_name, (active = 1 AND (`until` <= 0 OR `until` > ?)) AS in_force', [now()->getTimestampMs()])
                ->orderByDesc('in_force')
                ->orderByDesc('time')
                ->limit(self::LIMIT)
                ->get();

            foreach ($rows as $row) {
                $found[] = [
                    'kind' => $kind,
                    'active' => (bool) $row->in_force,
                    'reason' => (string) ($row->reason ?? ''),
                    'issued_by' => FindActivePunishment::issuer($row->banned_by_name),
                    'issued_at' => self::iso((int) $row->time),
                    'until' => (int) $row->until > 0 ? self::iso((int) $row->until) : null,
                    'time' => (int) $row->time,
                ];
            }
        }

        usort($found, fn (array $a, array $b): int => [$b['active'], $b['time']] <=> [$a['active'], $a['time']]);

        return array_map(
            fn (array $punishment): array => array_diff_key($punishment, ['time' => true]),
            array_slice($found, 0, self::LIMIT),
        );
    }

    private static function iso(int $milliseconds): string
    {
        return CarbonImmutable::createFromTimestampMs($milliseconds)->utc()->toIso8601String();
    }
}
