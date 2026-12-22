<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Support\MakesLuckPermsGroups;
use Tests\TestCase;

/** A purchase id that is used already, sent again with a huge number of days. */
class BuyRankHugeDaysTest extends TestCase
{
    use LazilyRefreshDatabase, MakesLuckPermsGroups;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->withPrices([30 => 1000])->create(['group' => 'dragon']);
        $this->luckPermsGroup('dragon', ['weight.20']);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);
        $this->buy(30)->assertCreated();
    }

    private function buy(int $days): TestResponse
    {
        return $this->actingAs($this->player)->postJson('/api/ranks/dragon/purchase', ['days' => $days, 'price' => 1000, 'purchase_id' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11'], self::FROM_WEBSITE);
    }

    public function test_a_huge_number_of_days_is_refused(): void
    {
        // days * 86400 would not fit an int: PHP makes it a float, and BuyRank::seconds() may only return an int.
        $this->assertSame(422, $this->buy(106751991167301)->status());
    }

    public function test_a_duration_the_rank_does_not_have_is_refused(): void
    {
        $this->assertSame(422, $this->buy(31)->status());
    }
}
