<?php

namespace Tests\Feature\Database;

use App\Models\Rank;
use App\Models\RankPrice;
use Database\Seeders\RankSeeder;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use RuntimeException;
use Tests\TestCase;

/** The seeder breaks off half way (a lost connection); run again, it must still fill the shop. */
class RankSeederBrokenOffTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function seedTwice(bool $breaks): array
    {
        $rows = 0;
        $brokeOff = false;
        $shouldBreak = $breaks;
        RankPrice::creating(function () use (&$breaks, &$rows): void {
            if ($breaks && ++$rows === 5) {
                $breaks = false;
                throw new RuntimeException('MySQL server has gone away');
            }
        });
        try {
            $this->seed(RankSeeder::class);
        } catch (RuntimeException) {
            $brokeOff = true;
        }
        $this->assertSame($shouldBreak, $brokeOff);
        $this->seed(RankSeeder::class);

        return Rank::query()->with('prices')->orderBy('sort_order')->get()->mapWithKeys(fn (Rank $rank): array => [$rank->group => $rank->prices->count()])->all();
    }

    public function test_a_second_run_fills_the_shop_after_a_broken_one(): void
    {
        $this->assertSame(['caster' => 2, 'archmage' => 2, 'sage' => 2, 'rune' => 2, 'dragon' => 2], $this->seedTwice(true));
    }

    public function test_a_second_run_changes_nothing_after_a_whole_one(): void
    {
        $this->assertSame(['caster' => 2, 'archmage' => 2, 'sage' => 2, 'rune' => 2, 'dragon' => 2], $this->seedTwice(false));
    }
}
