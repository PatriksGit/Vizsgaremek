<?php

namespace Tests\Feature\Http\Controllers;

use App\Actions\BuyRank;
use App\Actions\CheckSellableGroup;
use App\Models\Account;
use App\Models\Rank;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Closure;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\Support\FakeGameRedis;
use Tests\TestCase;

/**
 * POST /api/ranks/{group}/purchase (2026-12-18): RuneWeb's README "Website
 * contract". The runes, their `transactions` row and the order are written
 * together or not at all, and the same purchase id never charges twice.
 */
class BuyRankControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string ID = '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11';

    private Account $player;

    private Rank $rank;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
        $this->rank = Rank::factory()->withPrices([30 => 1000, 90 => 2600])->create(['group' => 'dragon', 'name' => 'Dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        $this->groupNode('dragon', 'weight.20');
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->player->uuid, 'name' => 'Steve', 'points' => 1500]);
    }

    private function groupNode(string $group, string $permission): void
    {
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => $group, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
    }

    private function playerHolds(string $group, int $expiry): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $this->player->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => $expiry, 'contexts' => '{}',
        ]);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function buy(array $body = [], string $group = 'dragon'): TestResponse
    {
        return $this->actingAs($this->player)->postJson("/api/ranks/{$group}/purchase", $body + ['days' => 30, 'price' => 1000, 'purchase_id' => self::ID], self::FROM_WEBSITE);
    }

    private function points(): int
    {
        return (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->player->uuid)->value('points');
    }

    private function redis(): FakeGameRedis
    {
        $redis = app(GameRedis::class);
        $this->assertInstanceOf(FakeGameRedis::class, $redis);

        return $redis;
    }

    private function assertNothingHappened(): void
    {
        $this->assertSame(1500, $this->points());
        $this->assertSame(0, PluginDatabase::table('runepoints', 'transactions')->count());
        $this->assertSame(0, PluginDatabase::table('runeweb', 'orders')->count());
        $this->assertSame([], $this->redis()->published);
    }

    public function test_a_guest_cannot_buy(): void
    {
        $this->postJson('/api/ranks/dragon/purchase', [], self::FROM_WEBSITE)->assertUnauthorized();

        $this->assertNothingHappened();
    }

    public function test_it_takes_the_runes_and_queues_the_order(): void
    {
        $this->buy()->assertCreated()->assertExactJson(['data' => ['group' => 'dragon', 'name' => 'Dragon', 'days' => 30]]);

        $this->assertSame(500, $this->points());

        $transaction = PluginDatabase::table('runepoints', 'transactions')->sole();
        $this->assertSame(
            [self::ID, $this->player->uuid, 'WEB_RANK', 1000, 500, 'Steve', 'website'],
            [$transaction->id, $transaction->uuid, $transaction->kind, (int) $transaction->amount, (int) $transaction->balance_after, $transaction->actor, $transaction->source],
        );

        $order = (array) PluginDatabase::table('runeweb', 'orders')->sole();
        $this->assertEquals([
            'purchase_ref' => self::ID, 'line' => 1, 'server' => 'global', 'type' => 'rank', 'item' => 'dragon', 'quantity' => 1,
            'duration_seconds' => 2592000, 'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'buyer_uuid' => null,
            'price' => 1000, 'currency' => 'rune', 'status' => 'pending', 'attempts' => 0, 'claimed_by' => null, 'claimed_at' => null,
            'delivered_at' => null, 'delivered_by' => null, 'reason' => null,
        ], array_diff_key($order, ['id' => 0, 'created_at' => 0]));
    }

    /** The plugin gives the rank: the website writes no LuckPerms row. */
    public function test_luckperms_is_not_written(): void
    {
        $this->buy()->assertCreated();

        $this->assertSame(0, PluginDatabase::table('luckperms', 'luckperms_user_permissions')->count());
    }

    public function test_the_game_is_told_after_the_commit(): void
    {
        $redis = new class extends FakeGameRedis
        {
            /** @var list<int> */
            public array $levels = [];

            protected function send(string $channel, string $message): void
            {
                $this->levels[] = DB::connection('global')->transactionLevel();
                parent::send($channel, $message);
            }
        };
        $this->app->instance(GameRedis::class, $redis);
        $outside = DB::connection('global')->transactionLevel();

        $this->buy()->assertCreated();

        $this->assertSame([['runepoints:changed', $this->player->uuid], ['runeweb:orders', '1']], $redis->published);
        $this->assertSame([$outside, $outside], $redis->levels);
    }

    public function test_a_dead_redis_is_still_a_purchase(): void
    {
        Exceptions::fake();
        $this->redis()->down = true;

        $this->buy()->assertCreated();

        $this->assertSame(500, $this->points());
    }

    public function test_the_same_purchase_sent_again_is_charged_once(): void
    {
        $this->buy()->assertCreated();
        // Whatever changed since, the purchase stands: too few runes for a second one, and a new price.
        $this->rank->prices()->where('days', 30)->update(['runes' => 1200]);

        $this->buy(['purchase_id' => strtoupper(self::ID)])->assertCreated()->assertJsonPath('data.days', 30);

        $this->assertSame(500, $this->points());
        $this->assertSame(1, PluginDatabase::table('runepoints', 'transactions')->count());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    /**
     * A double click: the first request commits after the second one looked for
     * the order, and took the runes the second one would need.
     */
    #[DataProvider('balancesForTheRace')]
    public function test_a_parallel_copy_answers_the_first_ones_purchase(int $balance): void
    {
        PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->player->uuid)->update(['points' => $balance]);
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            private bool $raced = false;

            public function purchase(string $uuid, int $amount, string $actor, string $purchaseId, Closure $order): void
            {
                if (! $this->raced) {
                    $this->raced = true;
                    parent::purchase($uuid, $amount, $actor, $purchaseId, $order);
                }

                parent::purchase($uuid, $amount, $actor, $purchaseId, $order);
            }
        });

        $this->buy()->assertCreated();

        $this->assertSame($balance - 1000, $this->points());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    /**
     * @return array<string, array{int}>
     */
    public static function balancesForTheRace(): array
    {
        return ['enough for two (the id is taken)' => [5000], 'enough for one only' => [1500]];
    }

    /** The first request commits while the second one is being checked, and the price changes right after it. */
    public function test_a_refusal_never_hides_a_purchase_that_was_made_meanwhile(): void
    {
        $this->app->instance(CheckSellableGroup::class, new class($this->player, $this->rank) extends CheckSellableGroup
        {
            private bool $raced = false;

            public function __construct(private readonly Account $player, private readonly Rank $rank) {}

            public function handle(string $group): void
            {
                if (! $this->raced) {
                    $this->raced = true;
                    app(BuyRank::class)->handle($this->player, $this->rank, 30, 1000, '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11');

                    throw ValidationException::withMessages(['group' => 'x']);
                }
            }
        });

        $this->buy()->assertCreated();

        $this->assertSame(500, $this->points());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    public function test_an_id_used_for_another_duration_is_refused(): void
    {
        $this->buy()->assertCreated();

        $this->buy(['days' => 90, 'price' => 2600])->assertUnprocessable()->assertJsonValidationErrors('purchase_id');

        $this->assertSame(500, $this->points());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    /** 106751991167301 days in seconds would not fit an int; the rank does not have 31 days at all. */
    #[TestWith([106751991167301])]
    #[TestWith([31])]
    public function test_a_used_id_with_a_duration_that_is_not_sold_is_refused(int $days): void
    {
        $this->buy()->assertCreated();

        $this->buy(['days' => $days])->assertUnprocessable();
    }

    public function test_another_players_purchase_id_is_refused(): void
    {
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => self::ID, 'server' => 'global', 'type' => 'rank', 'item' => 'dragon', 'duration_seconds' => 2592000,
            'player_uuid' => Account::factory()->create()->uuid, 'player_name' => 'Other', 'price' => 1000, 'currency' => 'rune',
        ]);

        $this->buy()->assertUnprocessable()->assertJsonValidationErrors('purchase_id');

        $this->assertSame(1500, $this->points());
        $this->assertSame(0, PluginDatabase::table('runepoints', 'transactions')->count());
    }

    public function test_the_id_of_a_game_transaction_is_refused_and_changes_nothing(): void
    {
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => self::ID, 'uuid' => $this->player->uuid, 'kind' => 'GIVE', 'amount' => 1, 'balance_after' => 1500, 'actor' => 'CONSOLE', 'source' => 'lobby',
        ]);

        $this->buy()->assertUnprocessable()->assertJsonValidationErrors('purchase_id');

        $this->assertSame(1500, $this->points());
        $this->assertSame(0, PluginDatabase::table('runeweb', 'orders')->count());
    }

    public function test_too_few_runes(): void
    {
        $this->buy(['days' => 90, 'price' => 2600])->assertConflict()->assertJsonPath('code', 'ranks.not_enough_runes');

        $this->assertNothingHappened();
    }

    public function test_a_changed_price_is_refused(): void
    {
        $this->buy(['price' => 900])->assertConflict()->assertJsonPath('code', 'ranks.price_changed');

        $this->assertNothingHappened();

        // The refused id is not used up: the popup sends it again with the new price.
        $this->buy()->assertCreated();
    }

    public function test_a_duration_that_is_not_sold_is_refused(): void
    {
        $this->buy(['days' => 60])->assertConflict()->assertJsonPath('code', 'ranks.not_for_sale');

        $this->assertNothingHappened();
    }

    public function test_an_unknown_rank_is_not_found(): void
    {
        $this->buy(group: 'nincs')->assertNotFound()->assertJsonPath('code', 'ranks.not_found');
    }

    public function test_a_season_sells_until_its_last_moment(): void
    {
        $this->freezeTime();
        $this->rank->update(['season_ends_at' => now()]);
        $this->buy()->assertConflict()->assertJsonPath('code', 'ranks.not_for_sale');
        $this->assertNothingHappened();

        $this->rank->update(['season_ends_at' => now()->addSecond()]);
        $this->buy()->assertCreated();
    }

    public function test_a_permanent_holder_cannot_buy_but_a_timed_one_can(): void
    {
        $this->playerHolds('dragon', now()->addDays(5)->getTimestamp());
        $this->buy()->assertCreated();

        $this->playerHolds('dragon', 0);
        $this->buy(['purchase_id' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a12'])->assertConflict()->assertJsonPath('code', 'ranks.already_permanent');

        $this->assertSame(500, $this->points());
    }

    /** RuneWeb reads a NULL duration as "for good"; it would fail a 0 after the runes were taken. */
    public function test_a_permanent_rank_is_ordered_without_a_duration(): void
    {
        $this->sellForGood();

        $this->buy(['days' => null])->assertCreated()->assertExactJson(['data' => ['group' => 'dragon', 'name' => 'Dragon', 'days' => null]]);

        $this->assertSame(500, $this->points());
        $this->assertNull(PluginDatabase::table('runeweb', 'orders')->sole()->duration_seconds);
    }

    public function test_a_permanent_purchase_sent_again_is_charged_once(): void
    {
        $this->sellForGood();
        $this->buy(['days' => null])->assertCreated();

        $this->buy(['days' => null])->assertCreated();

        $this->assertSame(500, $this->points());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    public function test_a_permanent_purchase_id_is_not_a_timed_ones(): void
    {
        $this->sellForGood();
        $this->buy(['days' => null])->assertCreated();

        $this->buy(['days' => 30])->assertUnprocessable()->assertJsonValidationErrors('purchase_id');
    }

    public function test_a_timed_holder_can_buy_it_for_good(): void
    {
        $this->sellForGood();
        $this->playerHolds('dragon', now()->addDays(5)->getTimestamp());

        $this->buy(['days' => null])->assertCreated();
    }

    #[DataProvider('ranksNotSoldThatWay')]
    public function test_a_rank_sells_only_the_way_it_is_priced(bool $permanent, ?int $days): void
    {
        if ($permanent) {
            $this->sellForGood();
        }

        $this->buy(['days' => $days])->assertConflict()->assertJsonPath('code', 'ranks.not_for_sale');

        $this->assertNothingHappened();
    }

    /**
     * @return array<string, array{bool, int|null}>
     */
    public static function ranksNotSoldThatWay(): array
    {
        return ['a timed rank for good' => [false, null], 'a permanent rank for 30 days' => [true, 30]];
    }

    /** The game has not given it yet, so LuckPerms does not know of it: a second purchase would be paid for nothing. */
    #[DataProvider('undeliveredStatuses')]
    public function test_a_rank_bought_for_good_cannot_be_bought_again_before_it_arrives(string $status): void
    {
        $this->sellForGood();
        $this->orderForGood($status);

        $this->buy(['days' => null])->assertConflict()->assertJsonPath('code', 'ranks.already_permanent')
            ->assertJsonPath('message', 'Ezt a rangot már megvetted örökre, hamarosan megkapod.');

        $this->assertSame(1500, $this->points());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function undeliveredStatuses(): array
    {
        return ['pending' => ['pending'], 'claimed' => ['claimed'], 'uncertain' => ['uncertain']];
    }

    /** A failed one was never given, and a delivered one may have been taken away by staff since. */
    #[DataProvider('settledStatuses')]
    public function test_a_settled_order_does_not_stop_a_purchase(string $status): void
    {
        $this->sellForGood();
        $this->orderForGood($status);

        $this->buy(['days' => null])->assertCreated();
    }

    /**
     * @return array<string, array{string}>
     */
    public static function settledStatuses(): array
    {
        return ['failed' => ['failed'], 'delivered' => ['delivered']];
    }

    /**
     * Two tabs at once, each with its own id: the first one commits after the
     * second one's checks, so only the check beside the debit can see it.
     */
    public function test_two_different_purchases_at_once_are_charged_once(): void
    {
        $this->sellForGood();
        PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->player->uuid)->update(['points' => 5000]);
        $this->app->instance(RunePointsWriter::class, new class(fn () => $this->orderForGood('pending')) extends RunePointsWriter
        {
            public function __construct(private readonly Closure $otherTab) {}

            public function purchase(string $uuid, int $amount, string $actor, string $purchaseId, Closure $order): void
            {
                ($this->otherTab)();

                parent::purchase($uuid, $amount, $actor, $purchaseId, $order);
            }
        });

        $this->buy(['days' => null])->assertConflict()->assertJsonPath('code', 'ranks.already_permanent');

        $this->assertSame(5000, $this->points());
        $this->assertSame(0, PluginDatabase::table('runepoints', 'transactions')->count());
        $this->assertSame(1, PluginDatabase::table('runeweb', 'orders')->count());
    }

    private function sellForGood(): void
    {
        $this->rank->prices()->delete();
        $this->rank->prices()->create(['days' => null, 'runes' => 1000]);
    }

    /** An order of the player for the rank for good, made by another purchase. */
    private function orderForGood(string $status): void
    {
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a99', 'server' => 'global', 'type' => 'rank', 'item' => 'dragon', 'duration_seconds' => null,
            'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'price' => 1000, 'currency' => 'rune', 'status' => $status,
        ]);
    }

    /** RuneWeb would fail the paid order of a deleted group, and staff power is never for sale. */
    #[DataProvider('unsellableGroups')]
    public function test_a_group_that_may_not_be_sold_any_more_is_refused(string $change): void
    {
        Exceptions::fake();
        if ($change === 'deleted') {
            PluginDatabase::table('luckperms', 'luckperms_groups')->delete();
        } else {
            $this->groupNode('dragon', '*');
        }

        $this->buy()->assertConflict()->assertJsonPath('code', 'ranks.not_for_sale');

        $this->assertNothingHappened();
    }

    /**
     * @return array<string, array{string}>
     */
    public static function unsellableGroups(): array
    {
        return ['deleted' => ['deleted'], 'given staff power' => ['staff']];
    }

    #[DataProvider('pluginsThePurchaseNeeds')]
    public function test_an_unreadable_plugin_is_503_and_changes_nothing(string $plugin): void
    {
        Exceptions::fake();
        $database = config("database.plugins.{$plugin}");
        config(["database.plugins.{$plugin}" => 'center_missing_test']);

        $this->buy()->assertServiceUnavailable()->assertJsonPath('code', 'ranks.purchase_unavailable');

        config(["database.plugins.{$plugin}" => $database]);
        $this->assertNothingHappened();
    }

    /**
     * @return array<string, array{string}>
     */
    public static function pluginsThePurchaseNeeds(): array
    {
        return ['LuckPerms' => ['luckperms'], 'RunePoints' => ['runepoints'], 'RuneWeb' => ['runeweb']];
    }

    /** The order's insert fails after the debit (a missing grant, a full disk): the runes come back. */
    public function test_a_failed_order_gives_the_runes_back(): void
    {
        Exceptions::fake();
        $this->app->instance(RunePointsWriter::class, new class extends RunePointsWriter
        {
            public function purchase(string $uuid, int $amount, string $actor, string $purchaseId, Closure $order): void
            {
                parent::purchase($uuid, $amount, $actor, $purchaseId, fn ($db) => $db->table('center_missing_test.orders')->insert(['line' => 1]));
            }
        });

        $this->buy()->assertServiceUnavailable()->assertJsonPath('code', 'ranks.purchase_unavailable');

        $this->assertNothingHappened();
    }

    /**
     * @param  array<string, mixed>  $body
     */
    #[DataProvider('invalidBodies')]
    public function test_validation(array $body, string $field): void
    {
        $this->buy($body)->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertNothingHappened();
    }

    /**
     * @return array<string, array{array<string, mixed>, string}>
     */
    public static function invalidBodies(): array
    {
        return [
            'days of 0' => [['days' => 0], 'days'],
            'no price' => [['price' => null], 'price'],
            'no purchase id' => [['purchase_id' => null], 'purchase_id'],
            'a purchase id that is no UUID' => [['purchase_id' => 'abc'], 'purchase_id'],
        ];
    }

    /** NULL days means "for good", so a body that only forgot them must not buy that. */
    public function test_a_body_without_the_days_key_is_refused(): void
    {
        $this->sellForGood();

        $this->actingAs($this->player)->postJson('/api/ranks/dragon/purchase', ['price' => 1000, 'purchase_id' => self::ID], self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors('days');

        $this->assertNothingHappened();
    }

    public function test_it_is_limited_per_account(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->buy(['days' => 60])->assertConflict();
        }

        $this->buy()->assertTooManyRequests();
        $this->assertNothingHappened();
    }
}
