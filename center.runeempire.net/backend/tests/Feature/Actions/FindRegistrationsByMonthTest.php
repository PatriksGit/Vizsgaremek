<?php

namespace Tests\Feature\Actions;

use App\Actions\FindRegistrationsByMonth;
use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

class FindRegistrationsByMonthTest extends TestCase
{
    use LazilyRefreshDatabase;

    /**
     * An explicit created_at always: MySQL fills a missing one from its own (real) clock, which travelTo does not move.
     */
    private function registeredAt(string ...$times): void
    {
        foreach ($times as $time) {
            Account::factory()->create(['created_at' => $time]);
        }
    }

    public function test_no_accounts_give_no_months(): void
    {
        $this->assertSame([], app(FindRegistrationsByMonth::class)->handle());
    }

    public function test_starts_one_empty_month_before_the_first_account(): void
    {
        $this->travelTo('2026-03-15 12:00:00');
        $this->registeredAt('2026-01-01 00:00:00');

        $this->assertSame([
            ['month' => '2025-12', 'new' => 0, 'total' => 0],
            ['month' => '2026-01', 'new' => 1, 'total' => 1],
            ['month' => '2026-02', 'new' => 0, 'total' => 1],
            ['month' => '2026-03', 'new' => 0, 'total' => 1],
        ], app(FindRegistrationsByMonth::class)->handle());
    }

    public function test_caps_at_twelve_months_with_a_baseline(): void
    {
        $this->travelTo('2026-12-01 12:00:00');
        $this->registeredAt('2025-06-10 10:00:00', '2026-01-01 00:00:00', '2026-03-05 10:00:00', '2026-03-05 10:00:00', '2026-11-30 23:30:00');

        $months = app(FindRegistrationsByMonth::class)->handle();

        $this->assertCount(12, $months);
        $this->assertSame('2026-01', $months[0]['month']);
        $this->assertSame('2026-12', $months[11]['month']);
        $byMonth = array_column($months, null, 'month');
        $this->assertSame(['month' => '2026-01', 'new' => 1, 'total' => 2], $byMonth['2026-01']);
        $this->assertSame(['month' => '2026-02', 'new' => 0, 'total' => 2], $byMonth['2026-02']);
        $this->assertSame(['month' => '2026-03', 'new' => 2, 'total' => 4], $byMonth['2026-03']);
        $this->assertSame(['month' => '2026-11', 'new' => 1, 'total' => 5], $byMonth['2026-11']);
        $this->assertSame(['month' => '2026-12', 'new' => 0, 'total' => 5], $byMonth['2026-12']);
    }

    public function test_day_31_does_not_overflow_the_window(): void
    {
        $this->travelTo('2026-03-31 12:00:00');
        $this->registeredAt('2026-03-31 10:00:00');

        $this->assertSame([
            ['month' => '2026-02', 'new' => 0, 'total' => 0],
            ['month' => '2026-03', 'new' => 1, 'total' => 1],
        ], app(FindRegistrationsByMonth::class)->handle());
    }

    public function test_now_is_on_the_mysql_clock(): void
    {
        config(['database.connections.global.clock_timezone' => 'Europe/Budapest']);
        // 23:30 UTC on 30 November is already December in Budapest.
        $this->travelTo('2026-11-30 23:30:00');
        $this->registeredAt('2026-11-10 10:00:00');

        $months = app(FindRegistrationsByMonth::class)->handle();

        $this->assertSame('2026-12', end($months)['month']);
    }
}
