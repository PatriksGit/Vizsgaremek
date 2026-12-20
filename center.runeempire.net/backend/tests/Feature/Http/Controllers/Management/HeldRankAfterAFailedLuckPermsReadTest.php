<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\FindRank;
use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/** LuckPerms fails once while the shop reads the weights; then staff open a player who holds two shop ranks. */
class HeldRankAfterAFailedLuckPermsReadTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private function shopRankOfSteve(bool $fails): ?string
    {
        config(['cache.default' => 'database']);
        Exceptions::fake();
        $steve = Account::factory()->create(['display_name' => 'Steve']);
        foreach (['caster' => 10, 'dragon' => 15] as $group => $weight) {
            Rank::factory()->create(['group' => $group, 'sort_order' => $weight]);
            $this->luckPermsGroup($group, ["weight.{$weight}"]);
            PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
                'uuid' => $steve->uuid, 'permission' => "group.{$group}", 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
            ]);
        }
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));
        $this->getJson('/api/ranks')->assertOk();
        $this->travel(2)->minutes();

        if ($fails) {
            $this->app->instance(FindRank::class, new class extends FindRank
            {
                public function shopDetails(array $groups): array
                {
                    throw new RuntimeException('LuckPerms timed out');
                }
            });
        }
        $this->getJson('/api/ranks')->assertOk();
        $this->app->forgetInstance(FindRank::class); // LuckPerms answers again

        return $this->getJson('/api/management/players/Steve', self::FROM_WEBSITE)->assertOk()->json('data.shop_rank.group');
    }

    public function test_staff_still_see_the_heavier_rank(): void
    {
        $this->assertSame('dragon', $this->shopRankOfSteve(true), 'Staff see the lighter of the two ranks.');
    }

    public function test_staff_see_the_heavier_rank(): void
    {
        $this->assertSame('dragon', $this->shopRankOfSteve(false));
    }
}
