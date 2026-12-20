<?php

namespace Tests\Feature\Actions;

use App\Actions\FindServerStats;
use App\Support\PluginDatabase;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class FindServerStatsTest extends TestCase
{
    use LazilyRefreshDatabase;

    private int $nextPlayer = 1;

    private function player(string $lastSeenAt, int $totalSeconds = 0): void
    {
        $n = $this->nextPlayer++;
        PluginDatabase::table('runeactivity', 'players')->insert([
            'uuid' => sprintf('00000000-0000-0000-0000-%012d', $n), 'name' => "P{$n}", 'name_lower' => "p{$n}", 'total_seconds' => $totalSeconds,
            'week_start' => '2026-11-30', 'monday' => 0, 'tuesday' => 0, 'wednesday' => 0, 'thursday' => 0,
            'friday' => 0, 'saturday' => 0, 'sunday' => 0, 'current_streak' => 0, 'best_streak' => 0,
            'last_login_day' => '2026-11-30', 'last_seen_at' => $lastSeenAt, 'last_batch' => 0,
        ]);
    }

    private function ban(int $active, int $until): void
    {
        PluginDatabase::table('litebans', 'litebans_bans')->insert([
            'uuid' => sprintf('11111111-0000-0000-0000-%012d', $this->nextPlayer++), 'ip' => '#offline#', 'reason' => 'Csalás',
            'banned_by_uuid' => 'aaaaaaaa-0000-0000-0000-000000000000', 'banned_by_name' => 'Mod1',
            'time' => now()->getTimestampMs(), 'until' => $until, 'silent' => 0, 'ipban' => 0, 'active' => $active,
        ]);
    }

    private function runes(int $points): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert([
            'uuid' => sprintf('22222222-0000-0000-0000-%012d', $this->nextPlayer++), 'name' => null, 'points' => $points,
        ]);
    }

    public function test_active_players_use_the_mysql_clock(): void
    {
        config(['database.connections.global.clock_timezone' => 'Asia/Tokyo', 'runeactivity.timezone' => 'America/New_York']);
        // 21:00 in Tokyo: the 30-day bound is 2026-11-01 21:00 there.
        $this->travelTo('2026-12-01 12:00:00');
        $this->player('2026-11-01 21:30:00');
        $this->player('2026-11-01 20:30:00');

        $this->assertSame(1, app(FindServerStats::class)->handle()['active_last_30_days']);
    }

    public function test_playtime_and_runes_are_sums(): void
    {
        $this->player('2026-11-30 10:00:00', 3600);
        $this->player('2026-11-30 10:00:00', 1800);
        $this->runes(100);
        $this->runes(250);

        $stats = app(FindServerStats::class)->handle();

        $this->assertSame(5400, $stats['playtime_seconds']);
        $this->assertSame(350, $stats['runes_total']);
    }

    public function test_empty_sources_give_zero_not_null(): void
    {
        $this->assertSame(
            ['active_last_30_days' => 0, 'playtime_seconds' => 0, 'bans_active' => 0, 'runes_total' => 0],
            app(FindServerStats::class)->handle(),
        );
    }

    public function test_bans_count_only_those_in_force(): void
    {
        $nowMs = now()->getTimestampMs();
        $this->ban(1, 0);
        $this->ban(1, $nowMs + 86_400_000);
        $this->ban(1, $nowMs - 86_400_000);
        $this->ban(0, 0);

        $this->assertSame(2, app(FindServerStats::class)->handle()['bans_active']);
    }

    /** @return array<string, array{string, list<string>}> */
    public static function sources(): array
    {
        return [
            'RuneActivity' => ['runeactivity', ['active_last_30_days', 'playtime_seconds']],
            'LiteBans' => ['litebans', ['bans_active']],
            'RunePoints' => ['runepoints', ['runes_total']],
        ];
    }

    /** @param list<string> $stats */
    #[DataProvider('sources')]
    public function test_an_unreadable_source_empties_only_its_own_stats(string $plugin, array $stats): void
    {
        config(["database.plugins.{$plugin}" => 'center_missing_db']);
        Exceptions::fake();

        $this->assertSame($stats, array_keys(app(FindServerStats::class)->handle(), null, true));
        Exceptions::assertReported(QueryException::class);
    }
}
