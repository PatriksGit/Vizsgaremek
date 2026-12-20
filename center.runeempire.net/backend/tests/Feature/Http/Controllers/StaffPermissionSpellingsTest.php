<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * LuckPerms reads a node after expanding it (shorthand {a,b} and (a|b), r=<regex>, the root wildcard typed
 * with its quotes: '*'), so CheckSellableGroup refuses these spellings too: a group with such a node gives what
 * the owner's rule refuses (every permission, luckperms.*, litebans.*), and any player could buy it.
 */
class StaffPermissionSpellingsTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @param  list<string>  $nodes */
    private function buyGroupWith(array $nodes): TestResponse
    {
        $player = Account::factory()->create(['display_name' => 'Steve']);
        Rank::factory()->withPrices([30 => 1000])->create(['group' => 'dragon', 'name' => 'Dragon']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'dragon']);
        foreach (['weight.20', ...$nodes] as $permission) {
            PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert([
                'name' => 'dragon', 'permission' => $permission, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
            ]);
        }
        PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $player->uuid, 'name' => 'Steve', 'points' => 1500]);

        return $this->actingAs($player)->postJson('/api/ranks/dragon/purchase', [
            'days' => 30, 'price' => 1000, 'purchase_id' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11',
        ], self::FROM_WEBSITE);
    }

    private function orders(): int
    {
        return PluginDatabase::table('runeweb', 'orders')->where('item', 'dragon')->count();
    }

    /** @return array<string, array{string}> */
    public static function staffNodes(): array
    {
        return [
            'the root wildcard in quotes' => ["'*'"],
            'a regex for everything' => ['r=.*'],
            'a regex for LuckPerms, capital R' => ['R=luckperms\..*'],
            'shorthand with braces' => ['{luckperms,essentials}.*'],
            'shorthand with brackets' => ['(litebans|essentials).ban'],
            'shorthand of the root wildcard' => ['{*}'],
            'shorthand inside the plugin name' => ['lite{bans}.ban'],
        ];
    }

    #[DataProvider('staffNodes')]
    public function test_a_group_that_gives_staff_power_is_not_sold(string $node): void
    {
        $answer = $this->buyGroupWith([$node]);

        $this->assertSame([0, 409], [$this->orders(), $answer->status()], "A rank giving {$node} was sold.");
    }

    /** @return array<string, array{string}> */
    public static function plainStaffNodes(): array
    {
        return ['*' => ['*'], 'luckperms.*' => ['luckperms.*'], 'litebans.ban' => ['litebans.ban']];
    }

    #[DataProvider('plainStaffNodes')]
    public function test_the_plain_spelling_is_refused(string $node): void
    {
        $this->buyGroupWith([$node])->assertStatus(409)->assertJsonPath('code', 'ranks.not_for_sale');

        $this->assertSame(0, $this->orders());
    }

    /** @return array<string, array{string}> */
    public static function harmlessNodes(): array
    {
        return [
            'a plain node' => ['essentials.fly'],
            'shorthand after a fixed plugin name' => ['essentials.kits.{caster,sage}'],
            'a plugin wildcard' => ['essentials.*'],
            'a prefix with braces' => ['prefix.100.{#ff0000}Dragon '],
        ];
    }

    #[DataProvider('harmlessNodes')]
    public function test_a_harmless_group_is_sold(string $node): void
    {
        $this->buyGroupWith([$node])->assertStatus(201);

        $this->assertSame(1, $this->orders());
    }
}
