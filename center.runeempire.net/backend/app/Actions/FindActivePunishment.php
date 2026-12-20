<?php

namespace App\Actions;

use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;

class FindActivePunishment
{
    /**
     * The player's strongest punishment in force: a staff lock on the account
     * (RuneAuth), then a ban, then a mute (LiteBans), the newest of its kind.
     * A lock has no end: it holds until staff lift it. A ban or a mute is in
     * force when it is not lifted (active) and not run out; LiteBans keeps
     * times in milliseconds and marks a permanent one with an end of 0 or less.
     *
     * @return array{kind: string, until: string|null, issued_at: string, issued_by: string, reason: string}|null
     */
    public function handle(Account $account): ?array
    {
        if ($account->lock !== null) {
            return [
                'kind' => 'lock',
                'until' => null,
                'issued_at' => $account->lock->locked_at->toIso8601String(),
                'issued_by' => self::issuer($account->lock->locked_by),
                'reason' => (string) $account->lock->reason,
            ];
        }

        foreach (['ban' => 'litebans_bans', 'mute' => 'litebans_mutes'] as $kind => $table) {
            $punishment = PluginDatabase::table('litebans', $table)
                ->where('uuid', $account->uuid)
                // A BIT(1) column: compared as a number, not as a bound string.
                ->whereRaw('active = 1')
                ->where(fn (Builder $query) => $query->where('until', '<=', 0)->orWhere('until', '>', now()->getTimestampMs()))
                ->orderByDesc('time')
                ->first();

            if ($punishment !== null) {
                return [
                    'kind' => $kind,
                    'until' => $punishment->until > 0 ? self::iso((int) $punishment->until) : null,
                    'issued_at' => self::iso((int) $punishment->time),
                    'issued_by' => self::issuer($punishment->banned_by_name),
                    'reason' => (string) ($punishment->reason ?? ''),
                ];
            }
        }

        return null;
    }

    /**
     * Who gave a lock, a ban or a mute. From the server console RuneAuth writes
     * `Console`, and so does LiteBans (config.yml, console_sender_name).
     */
    public static function issuer(?string $name): string
    {
        return $name === null || $name === 'Console' ? 'Konzol' : $name;
    }

    private static function iso(int $milliseconds): string
    {
        return CarbonImmutable::createFromTimestampMs($milliseconds)->utc()->toIso8601String();
    }
}
