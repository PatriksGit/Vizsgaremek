<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/**
 * One failed read of LuckPerms: the last good answer is still in the cache (under `:last`, given to whoever comes
 * DURING a read), so the shop must keep its order and colours. The cache store is the production one (database).
 */
class ShopAfterAFailedLuckPermsReadTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @return list<array{string, string|null}> each rank's group and colour, after a good read and one that fails or not */
    private function shop(bool $fails): array
    {
        config(['cache.default' => 'database']);
        Exceptions::fake();
        foreach (['dragon' => 15, 'caster' => 10] as $group => $weight) {
            Rank::factory()->create(['group' => $group, 'sort_order' => 100 - $weight, 'color' => null]);
            foreach (["weight.{$weight}", 'meta.color.#AABBCC'] as $permission) {
                PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
                    'name' => $group, 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
                ]);
            }
        }
        $this->getJson('/api/ranks')->assertOk();
        $this->travel(2)->minutes();

        if ($fails) {
            config(['database.plugins.luckperms' => 'center_missing_test']);
        }

        return array_map(fn (array $rank): array => [$rank['group'], $rank['color']], $this->getJson('/api/ranks')->assertOk()->json('data'));
    }

    public function test_a_failed_read_keeps_the_last_good_order_and_colours(): void
    {
        $this->assertSame([['caster', '#AABBCC'], ['dragon', '#AABBCC']], $this->shop(true));
    }

    public function test_a_good_read_gives_the_order_and_colours(): void
    {
        $this->assertSame([['caster', '#AABBCC'], ['dragon', '#AABBCC']], $this->shop(false));
    }
}
