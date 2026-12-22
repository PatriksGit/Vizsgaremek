<?php

namespace Tests\Feature\Http\Controllers;

use App\Exceptions\Management\RunesBusy;
use App\Models\Account;
use App\Models\Rank;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Closure;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\FakeGameRedis;
use Tests\Support\MakesRankUploads;
use Tests\TestCase;

/** The same purchase or transfer sent twice: whatever refuses the second try, the answer is the first one's success. */
class RuneWriteAnsweredByItsFirstTryTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads;

    private const string ID = '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11';

    private Account $steve;

    protected function setUp(): void
    {
        parent::setUp();

        $this->steve = Account::factory()->create(['display_name' => 'Steve']);
        Account::factory()->create(['display_name' => 'Alex']);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->steve->uuid, 'name' => 'Steve', 'points' => 5000]);
    }

    /** @param  int|null  $days  null: for good */
    private function sell(?int $days): void
    {
        $this->luckPermsGroup('dragon');
        $rank = Rank::factory()->create(['group' => 'dragon']);
        $rank->prices()->delete();
        $rank->prices()->create(['days' => $days, 'runes' => 1000]);
    }

    private function buy(?int $days): TestResponse
    {
        return $this->actingAs($this->steve)->postJson('/api/ranks/dragon/purchase', ['days' => $days, 'price' => 1000, 'purchase_id' => self::ID], self::FROM_WEBSITE);
    }

    private function send(): TestResponse
    {
        return $this->actingAs($this->steve)->postJson('/api/me/rune-transfers', ['recipient' => 'Alex', 'amount' => 1000, 'transfer_id' => self::ID], self::FROM_WEBSITE);
    }

    private function points(): int
    {
        return (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->steve->uuid)->value('points');
    }

    /** The first try commits after this one looked for it; then this one is refused: by the real writer, or because the row is held. */
    private function firstTryCommitsMeanwhile(bool $thenBusy): void
    {
        $this->app->instance(RunePointsWriter::class, new class($thenBusy) extends RunePointsWriter
        {
            public function __construct(private readonly bool $thenBusy) {}

            public function purchase(string $uuid, int $amount, string $actor, string $purchaseId, Closure $order): void
            {
                parent::purchase($uuid, $amount, $actor, $purchaseId, $order);

                if ($this->thenBusy) {
                    throw new RunesBusy;
                }
                parent::purchase($uuid, $amount, $actor, $purchaseId, $order);
            }

            public function transfer(string $fromUuid, string $toUuid, int $amount, string $actor, string $transferId): void
            {
                parent::transfer($fromUuid, $toUuid, $amount, $actor, $transferId);

                throw new RunesBusy;
            }
        });
    }

    public function test_a_copy_of_a_purchase_for_good_is_not_told_that_the_rank_is_already_theirs(): void
    {
        $this->sell(null);
        $this->firstTryCommitsMeanwhile(thenBusy: false);

        $this->buy(null)->assertCreated();

        $this->assertSame(4000, $this->points());
    }

    public function test_a_copy_of_a_purchase_that_found_the_balance_held_is_answered(): void
    {
        $this->sell(30);
        $this->firstTryCommitsMeanwhile(thenBusy: true);

        $this->buy(30)->assertCreated();

        $this->assertSame(4000, $this->points());
    }

    public function test_a_copy_of_a_transfer_that_found_the_balance_held_is_answered(): void
    {
        $this->firstTryCommitsMeanwhile(thenBusy: true);

        $this->send()->assertCreated();

        $this->assertSame(4000, $this->points());
    }

    /** The first request may have died after its commit, before it told the game. */
    public function test_a_purchase_sent_again_tells_the_game_again(): void
    {
        $this->sell(30);
        $this->buy(30)->assertCreated();
        $redis = app(GameRedis::class);
        $this->assertInstanceOf(FakeGameRedis::class, $redis);
        $redis->published = [];

        $this->buy(30)->assertCreated();

        $this->assertSame([['runepoints:changed', $this->steve->uuid], ['runeweb:orders', '1']], $redis->published);
    }

    /** A 503 of a money write reaches the log: the player's answer says nothing about the cause. */
    #[DataProvider('writes')]
    public function test_a_database_that_failed_is_reported(string $write): void
    {
        Exceptions::fake();
        $this->sell(30);
        config(['database.plugins.runepoints' => 'center_missing_test']);

        ($write === 'purchase' ? $this->buy(30) : $this->send())->assertServiceUnavailable();

        Exceptions::assertReportedCount(1);
    }

    /** @return array<string, array{string}> */
    public static function writes(): array
    {
        return ['purchase' => ['purchase'], 'transfer' => ['transfer']];
    }
}
