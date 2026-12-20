<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** What an order already in RuneWeb's queue means for a purchase, and a held balance row is a 409. */
class BuyRankOtherOrdersTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->withPrices([30 => 1000])->create(['group' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => 'dragon', 'permission' => 'weight.20', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    private function buy(?string $purchaseId = null): TestResponse
    {
        return $this->actingAs($this->player)->postJson('/api/ranks/dragon/purchase', ['days' => 30, 'price' => 1000, 'purchase_id' => $purchaseId ?? fake()->uuid()], self::FROM_WEBSITE);
    }

    public function test_the_id_of_another_ranks_purchase_is_refused(): void
    {
        $id = fake()->uuid();
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => $id, 'server' => 'global', 'type' => 'rank', 'item' => 'sage', 'duration_seconds' => 2592000,
            'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'price' => 1000, 'currency' => 'rune',
        ]);

        $this->buy($id)->assertUnprocessable()->assertJsonValidationErrors('purchase_id');
    }

    /** The first answer was lost, and LuckPerms went down before the second try: the purchase still stands. */
    public function test_a_purchase_sent_again_is_answered_without_luckperms(): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);
        $id = fake()->uuid();
        $this->buy($id)->assertCreated();
        config(['database.plugins.luckperms' => 'center_missing_test']);

        $this->buy($id)->assertCreated();
    }

    #[DataProvider('ordersThatDoNotCount')]
    public function test_an_order_that_is_not_this_one_for_good_does_not_stop_a_purchase(bool $own, string $group, ?int $seconds): void
    {
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => fake()->uuid(), 'server' => 'global', 'type' => 'rank', 'item' => $group, 'duration_seconds' => $seconds,
            'player_uuid' => $own ? $this->player->uuid : Account::factory()->create()->uuid, 'player_name' => 'Steve', 'price' => 1000, 'currency' => 'rune',
        ]);

        $this->buy()->assertCreated();
    }

    /**
     * @return array<string, array{bool, string, int|null}>
     */
    public static function ordersThatDoNotCount(): array
    {
        return ['another player\'s' => [false, 'dragon', null], 'another rank\'s' => [true, 'sage', null], 'a timed one' => [true, 'dragon', 2592000]];
    }

    /** Another connection holds the player's row, as a game server would. */
    public function test_a_balance_held_elsewhere_is_busy(): void
    {
        config(['database.connections.global_holder' => config('database.connections.global')]);
        $holder = DB::connection('global_holder');
        $holder->beginTransaction();

        try {
            $holder->table(config('database.plugins.runepoints').'.balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);

            $this->buy()->assertConflict()->assertJsonPath('code', 'ranks.purchase_busy');
        } finally {
            $holder->rollBack();
            DB::purge('global_holder');
        }
    }
}
