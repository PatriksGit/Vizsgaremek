<?php

namespace Tests\Feature\Actions;

use App\Actions\FindPunishments;
use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * An account's LiteBans bans and mutes for the player page: in force first,
 * then the newest, at most the limit over both tables.
 */
class FindPunishmentsTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const NOW = '2026-12-01 12:00:00';

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(CarbonImmutable::parse(self::NOW, 'UTC'));
        $this->account = Account::factory()->create(['display_name' => 'Steve']);
    }

    private function ms(string $time): int
    {
        return CarbonImmutable::parse($time, 'UTC')->getTimestampMs();
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function punishment(string $table, array $overrides = []): void
    {
        PluginDatabase::table('litebans', $table)->insert($overrides + [
            'uuid' => $this->account->uuid, 'ip' => '#offline#', 'reason' => 'Szerver szidása',
            'banned_by_uuid' => 'aaaaaaaa-0000-0000-0000-000000000000', 'banned_by_name' => 'Strix7956',
            'time' => $this->ms('2026-11-20 10:00:00'), 'until' => $this->ms('2026-12-10 10:00:00'),
            'silent' => 0, 'ipban' => 0, 'active' => 1,
        ]);
    }

    public function test_bans_and_mutes_in_force_come_first_then_the_newest(): void
    {
        $this->punishment('litebans_bans', ['reason' => 'old lifted ban', 'active' => 0, 'time' => $this->ms('2026-11-30 10:00:00')]);
        $this->punishment('litebans_bans', ['reason' => 'old ban in force', 'time' => $this->ms('2026-11-01 10:00:00')]);
        $this->punishment('litebans_mutes', ['reason' => 'new mute in force', 'time' => $this->ms('2026-11-25 10:00:00')]);
        $this->punishment('litebans_mutes', ['reason' => 'older lifted mute', 'active' => 0, 'time' => $this->ms('2026-11-10 10:00:00')]);

        $found = app(FindPunishments::class)->handle($this->account);

        $this->assertSame(['new mute in force', 'old ban in force', 'old lifted ban', 'older lifted mute'], array_column($found, 'reason'));
        $this->assertSame([true, true, false, false], array_column($found, 'active'));
        $this->assertSame(['mute', 'ban', 'ban', 'mute'], array_column($found, 'kind'));
        $this->assertSame([
            'kind' => 'mute', 'active' => true, 'reason' => 'new mute in force', 'issued_by' => 'Strix7956',
            'issued_at' => '2026-11-25T10:00:00+00:00', 'until' => '2026-12-10T10:00:00+00:00',
        ], $found[0]);
    }

    public function test_a_lifted_or_run_out_punishment_is_past(): void
    {
        $this->punishment('litebans_bans', ['reason' => 'lifted', 'active' => 0]);
        $this->punishment('litebans_mutes', ['reason' => 'run out', 'until' => $this->ms('2026-11-30 10:00:00')]);

        $found = app(FindPunishments::class)->handle($this->account);

        $this->assertCount(2, $found);
        $this->assertSame([false, false], array_column($found, 'active'));
    }

    public function test_a_permanent_one_has_no_end(): void
    {
        $this->punishment('litebans_bans', ['until' => 0]);
        $this->punishment('litebans_mutes', ['until' => -1, 'time' => $this->ms('2026-11-21 10:00:00')]);

        $found = app(FindPunishments::class)->handle($this->account);

        $this->assertSame([null, null], array_column($found, 'until'));
        $this->assertSame([true, true], array_column($found, 'active'));
    }

    public function test_at_most_ten_over_both_tables(): void
    {
        for ($i = 0; $i < 8; $i++) {
            $this->punishment('litebans_bans', ['active' => 0, 'time' => $this->ms('2026-11-01 10:00:00') + $i * 1000]);
            $this->punishment('litebans_mutes', ['active' => 0, 'time' => $this->ms('2026-11-02 10:00:00') + $i * 1000]);
        }

        $this->assertCount(10, app(FindPunishments::class)->handle($this->account));
        $this->assertCount(3, app(FindPunishments::class)->handle($this->account, 3));
    }

    public function test_only_the_accounts_own_uuid_counts(): void
    {
        $this->punishment('litebans_bans', ['uuid' => Account::factory()->create()->uuid]);

        $this->assertSame([], app(FindPunishments::class)->handle($this->account));
    }

    public function test_no_name_is_konzol(): void
    {
        $this->punishment('litebans_bans', ['banned_by_name' => null]);

        $this->assertSame('Konzol', app(FindPunishments::class)->handle($this->account)[0]['issued_by']);
    }
}
