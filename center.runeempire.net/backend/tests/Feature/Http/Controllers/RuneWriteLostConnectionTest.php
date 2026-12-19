<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * MySQL drops the connection in the middle of a rune write. Committed data and real connections: no wrapping
 * transaction on `global`.
 */
class RuneWriteLostConnectionTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const string ID = '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11';

    /** @var array<int, string> */
    protected $connectionsToTransact = ['mysql'];

    private Account $steve;

    private Account $alex;

    protected function setUp(): void
    {
        parent::setUp();
        // The first query on mysql builds the test tables, the accounts table too.
        DB::connection('mysql')->select('SELECT 1');

        $this->steve = Account::factory()->create(['display_name' => 'Steve', 'email' => 'a5steve@example.com']);
        $this->alex = Account::factory()->create(['display_name' => 'Alex', 'email' => 'a5alex@example.com']);
        Rank::factory()->withPrices([30 => 1000])->create(['group' => 'dragon', 'name' => 'Dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
            'name' => 'dragon', 'permission' => 'weight.20', 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $this->steve->uuid, 'name' => 'Steve', 'points' => 5000]);
        config(['database.connections.killer' => config('database.connections.global')]);
    }

    protected function tearDown(): void
    {
        foreach ([['luckperms', 'luckperms_groups'], ['luckperms', 'luckperms_group_permissions'], ['runepoints', 'balances'], ['runepoints', 'transactions'], ['runeweb', 'orders']] as [$plugin, $table]) {
            PluginDatabase::table($plugin, $table)->delete();
        }
        Account::query()->delete();
        DB::purge('killer');

        parent::tearDown();
    }

    private function request(string $write): TestResponse
    {
        $this->actingAs($this->steve);

        return $write === 'purchase'
            ? $this->postJson('/api/ranks/dragon/purchase', ['days' => 30, 'price' => 1000, 'purchase_id' => self::ID], self::FROM_WEBSITE)
            : $this->postJson('/api/me/rune-transfers', ['recipient' => 'Alex', 'amount' => 1000, 'transfer_id' => self::ID], self::FROM_WEBSITE);
    }

    /** Kills the write's own MySQL connection once, right before its COMMIT or right after its debit. */
    private function dropTheConnection(string $when): void
    {
        $debited = $dropped = false;
        $drop = function () use (&$dropped): void {
            $dropped = true;
            DB::connection('killer')->statement('KILL '.DB::connection('global')->getPdo()->query('SELECT CONNECTION_ID()')->fetchColumn());
        };
        Event::listen(QueryExecuted::class, function (QueryExecuted $query) use (&$debited, &$dropped, $when, $drop): void {
            if (! $dropped && $query->connectionName === 'global' && str_contains($query->sql, 'points = points - ?')) {
                $debited = true;
                if ($when === 'after the debit') {
                    $drop();
                }
            }
        });
        Event::listen(TransactionCommitting::class, function (TransactionCommitting $event) use (&$debited, &$dropped, $when, $drop): void {
            if ($when === 'at the commit' && $debited && ! $dropped && $event->connectionName === 'global') {
                $drop();
            }
        });
    }

    private function points(): int
    {
        return (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $this->steve->uuid)->value('points');
    }

    #[DataProvider('drops')]
    public function test_a_lost_connection_answers_the_documented_503(string $write, string $when, string $code): void
    {
        Exceptions::fake();
        $this->dropTheConnection($when);

        $response = $this->request($write);
        $this->assertSame(5000, $this->points(), 'nothing was taken');

        $this->assertSame([503, $code], [$response->status(), $response->json('code')]);
    }

    /**
     * @return array<string, array{string, string, string}>
     */
    public static function drops(): array
    {
        return [
            'purchase, at the commit' => ['purchase', 'at the commit', 'ranks.purchase_unavailable'],
            'purchase, after the debit' => ['purchase', 'after the debit', 'ranks.purchase_unavailable'],
            'transfer, at the commit' => ['transfer', 'at the commit', 'runes.transfer_unavailable'],
            'transfer, after the debit' => ['transfer', 'after the debit', 'runes.transfer_unavailable'],
        ];
    }

    /** The same id sent again after the drop is charged once; without a drop it simply works. */
    #[DataProvider('drops')]
    public function test_the_same_id_sent_again_is_charged_once(string $write, string $when, string $code): void
    {
        Exceptions::fake();
        $this->dropTheConnection($when);
        $this->request($write);

        $this->request($write)->assertCreated();
        $this->request($write)->assertCreated();

        $this->assertSame(4000, $this->points());
    }
}
