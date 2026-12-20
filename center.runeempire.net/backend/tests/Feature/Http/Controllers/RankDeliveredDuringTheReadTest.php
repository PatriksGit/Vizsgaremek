<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** RuneWeb gives a bought rank while GET /api/me/ranks is being answered. */
class RankDeliveredDuringTheReadTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->create(['group' => 'dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => fake()->uuid(), 'server' => 'global', 'type' => 'rank', 'item' => 'dragon', 'duration_seconds' => 2592000,
            'player_uuid' => $this->player->uuid, 'player_name' => 'Steve', 'price' => 1000, 'currency' => 'rune', 'status' => 'claimed',
        ]);
    }

    /** RuneWeb's own order: LuckPerms first, then the order is closed. */
    private function deliver(): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $this->player->uuid, 'permission' => 'group.dragon', 'value' => 1, 'server' => 'global', 'world' => 'global',
            'expiry' => now()->addDays(30)->getTimestamp(), 'contexts' => '{}',
        ]);
        PluginDatabase::table('runeweb', 'orders')->update(['status' => 'delivered']);
    }

    /** @return list<string> */
    private function myRanks(): array
    {
        return $this->actingAs($this->player)->getJson('/api/me/ranks')->assertOk()->json('data.*.group');
    }

    public function test_a_rank_delivered_between_the_reads_is_still_shown(): void
    {
        // Between the endpoint's first plugin read and its next one, whichever comes first.
        $delivered = false;
        DB::connection('global')->listen(function (QueryExecuted $query) use (&$delivered): void {
            if (! $delivered && preg_match('/^select.*(luckperms_user_permissions|orders)/is', $query->sql) === 1) {
                $delivered = true;
                $this->deliver();
            }
        });

        $ranks = $this->myRanks();

        $this->assertTrue($delivered);
        $this->assertSame(['dragon'], $ranks, 'the rank just bought is neither held nor on its way');
    }

    public function test_a_rank_delivered_before_the_reads_is_held(): void
    {
        $this->assertSame(['dragon'], $this->myRanks());
        $this->deliver();
        $this->assertSame(['dragon'], $this->myRanks());
    }
}
