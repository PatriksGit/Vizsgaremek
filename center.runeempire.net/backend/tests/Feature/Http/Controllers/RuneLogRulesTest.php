<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Rules of the Napló and of the transfer that no other test names. */
class RuneLogRulesTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
    }

    private function row(string $kind, string $actor, string $source): string
    {
        $id = fake()->uuid();
        PluginDatabase::table('runepoints', 'transactions')->insert([
            'id' => $id, 'uuid' => $this->player->uuid, 'kind' => $kind, 'amount' => 200, 'balance_after' => 1000, 'actor' => $actor, 'source' => $source,
        ]);

        return $id;
    }

    /** @return array<string, mixed> */
    private function onlyRow(): array
    {
        return $this->actingAs($this->player)->getJson('/api/me/rune-log')->assertOk()->assertJsonCount(1, 'data')->json('data.0');
    }

    /** "Api" is a system actor in game, but the website writes only real accounts' names. */
    public function test_a_manager_named_like_a_system_actor_is_named_on_a_website_change(): void
    {
        Account::factory()->create(['display_name' => 'Api']);
        $this->row('WEB_GIVE', 'Api', 'website');

        $this->assertSame('Api', $this->onlyRow()['by']);
    }

    public function test_a_rank_bought_for_good_has_no_days(): void
    {
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => $this->row('WEB_RANK', 'Steve', 'website'), 'server' => 'global', 'type' => 'rank', 'item' => 'dragon', 'duration_seconds' => null,
            'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'price' => 200, 'currency' => 'rune',
        ]);

        $this->assertSame(['group' => 'dragon', 'name' => 'Dragon', 'days' => null, 'status' => 'pending'], $this->onlyRow()['rank']);
    }

    /** A plugin's name may hold anything: the actor column is utf8mb4, the accounts' username ascii. */
    public function test_an_actor_outside_ascii_is_a_plugin(): void
    {
        $this->row('TAKE', 'Bolt-Őr 🛒', 'lobby');

        $this->assertSame(['purchase', null], [$this->onlyRow()['kind'], $this->onlyRow()['by']]);
    }

    /** A negative transfer would take the receiver's runes. */
    #[DataProvider('amountsBelowOne')]
    public function test_a_transfer_below_one_is_refused(int $amount): void
    {
        $other = Account::factory()->create();
        foreach ([$this->player, $other] as $account) {
            PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $account->uuid, 'name' => null, 'points' => 100]);
        }

        try {
            app(RunePointsWriter::class)->transfer($this->player->uuid, $other->uuid, $amount, 'Steve', fake()->uuid());
            $this->fail("A transfer of {$amount} was accepted.");
        } catch (InvalidArgumentException) {
        }

        $this->assertSame([100, 100], PluginDatabase::table('runepoints', 'balances')->pluck('points')->all());
    }

    /**
     * @return array<string, array{int}>
     */
    public static function amountsBelowOne(): array
    {
        return ['nothing' => [0], 'a negative one' => [-5]];
    }
}
