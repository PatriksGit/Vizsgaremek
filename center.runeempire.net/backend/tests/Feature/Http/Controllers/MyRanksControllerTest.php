<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/**
 * GET /api/me/ranks: every shop rank the player holds or waits for.
 */
class MyRanksControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $player;

    protected function setUp(): void
    {
        parent::setUp();

        $this->player = Account::factory()->create();
        foreach (['caster', 'sage', 'rune', 'dragon'] as $order => $group) {
            Rank::factory()->create(['group' => $group, 'sort_order' => $order]);
            PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $group]);
        }
    }

    private function holds(string $group, int $expiry): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $this->player->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => $expiry, 'contexts' => '{}',
        ]);
    }

    private function order(string $group, string $status, ?string $uuid = null): void
    {
        PluginDatabase::table('runeweb', 'orders')->insert([
            'purchase_ref' => fake()->uuid(), 'server' => 'global', 'type' => 'rank', 'item' => $group, 'duration_seconds' => 2592000,
            'player_uuid' => $uuid ?? $this->player->uuid, 'player_name' => 'Steve', 'price' => 1000, 'currency' => 'rune', 'status' => $status,
        ]);
    }

    public function test_a_guest_is_refused(): void
    {
        $this->getJson('/api/me/ranks')->assertUnauthorized();
    }

    public function test_every_held_or_awaited_rank_is_listed(): void
    {
        $ends = now()->addDays(10)->startOfSecond();
        $this->holds('caster', $ends->getTimestamp());
        $this->holds('sage', 0);
        $this->order('caster', 'claimed');
        $this->order('rune', 'pending');
        $this->order('dragon', 'delivered');
        $this->order('dragon', 'failed');
        $this->order('dragon', 'pending', Account::factory()->create()->uuid);

        $this->actingAs($this->player)->getJson('/api/me/ranks')->assertOk()->assertExactJson(['data' => [
            ['group' => 'caster', 'expires_at' => $ends->utc()->toIso8601String(), 'permanent' => false, 'pending' => true],
            ['group' => 'sage', 'expires_at' => null, 'permanent' => true, 'pending' => false],
            ['group' => 'rune', 'expires_at' => null, 'permanent' => false, 'pending' => true],
        ]]);
    }

    /** The game server stopped in the middle of the delivery: staff decide, and until then the player must not buy it again. */
    public function test_an_uncertain_order_is_still_awaited(): void
    {
        $this->order('dragon', 'uncertain');

        $this->actingAs($this->player)->getJson('/api/me/ranks')->assertOk()->assertExactJson(['data' => [
            ['group' => 'dragon', 'expires_at' => null, 'permanent' => false, 'pending' => true],
        ]]);
    }

    public function test_an_unreadable_runeweb_still_lists_the_held_ones(): void
    {
        Exceptions::fake();
        $this->holds('sage', 0);
        config(['database.plugins.runeweb' => 'center_missing_test']);

        $this->actingAs($this->player)->getJson('/api/me/ranks')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.pending', false);

        Exceptions::assertReportedCount(1);
    }
}
