<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/** A rank on sale whose LuckPerms group may not be sold any more: BuyRank reports it, so that staff learn of it. */
class UnsellableRankIsReportedTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->withPrices([30 => 1000])->create(['group' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);
        Exceptions::fake();
    }

    private function buy(): string
    {
        return (string) $this->actingAs($this->player)->postJson('/api/ranks/dragon/purchase', ['days' => 30, 'price' => 1000, 'purchase_id' => fake()->uuid()], self::FROM_WEBSITE)->json('code');
    }

    public function test_a_rank_that_may_not_be_sold_any_more_is_reported(): void
    {
        // The group lost its weight in LuckPerms: nobody can buy the rank, and the shop still shows it.
        $this->assertSame('ranks.not_for_sale', $this->buy());

        $this->assertCount(1, Exceptions::reported(), 'nothing about the unsellable rank reached the log or Sentry');
    }

    public function test_an_unreadable_luckperms_is_reported(): void
    {
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $this->assertSame('ranks.purchase_unavailable', $this->buy());

        $this->assertCount(1, Exceptions::reported());
    }
}
