<?php

namespace Tests\Feature\Http\Controllers;

use App\Actions\FindRank;
use App\Models\Rank;
use Closure;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use RuntimeException;
use Tests\TestCase;

/**
 * The shop list is public. While one visitor's LuckPerms read is under way (up to the 5 s connection timeout
 * when its server does not answer), every other visitor must get the last answer, not start the same read and hold a PHP worker for as long.
 * The cache store is the production one (database).
 */
class SlowLuckPermsShopTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** How many reads of LuckPerms were started. */
    private int $reads = 0;

    /** LuckPerms does not answer; $others visitors open the shop before the first read gives up. */
    private function openShopWithVisitorsDuringTheRead(int $others): void
    {
        config(['cache.default' => 'database']);
        Rank::factory()->create(['group' => 'caster']);
        $this->app->instance(FindRank::class, new class(function () use ($others): void {
            if (++$this->reads <= $others) {
                $this->getJson('/api/ranks')->assertOk();
            }
        }) extends FindRank
        {

            public function __construct(private readonly Closure $meanwhile) {}

            public function shopDetails(array $groups): array
            {
                ($this->meanwhile)();

                throw new RuntimeException('LuckPerms timed out');
            }
        });

        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.0.group', 'caster');
    }

    public function test_visitors_during_a_slow_read_do_not_each_start_one(): void
    {
        $this->openShopWithVisitorsDuringTheRead(9);

        $this->assertSame(1, $this->reads, 'Every visitor waited for LuckPerms on their own.');
    }

    public function test_visitors_after_the_read_do_not_start_one(): void
    {
        $this->openShopWithVisitorsDuringTheRead(0);
        for ($i = 0; $i < 9; $i++) {
            $this->getJson('/api/ranks')->assertOk();
        }

        $this->assertSame(1, $this->reads);
    }
}
