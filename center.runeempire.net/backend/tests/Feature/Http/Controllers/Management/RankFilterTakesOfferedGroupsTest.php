<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * The Rang filter offers every group some account holds. LuckPerms takes any group name without a
 * space, so an offered one must also be accepted back.
 */
class RankFilterTakesOfferedGroupsTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private function chooseTheOfferedGroup(string $group): void
    {
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));
        $holder = Account::factory()->create(['display_name' => 'Holder']);
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => $group]);
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert([
            'uuid' => $holder->uuid, 'permission' => 'group.'.$group, 'value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}',
        ]);

        $offered = $this->getJson('/api/management/players', self::FROM_WEBSITE)->assertOk()->json('meta.ranks.0.group');
        $this->assertSame($group, $offered);

        $answer = $this->getJson('/api/management/players?'.http_build_query(['rang' => $offered]), self::FROM_WEBSITE);
        $this->assertSame([200, ['Holder']], [$answer->status(), $answer->json('data.*.name')], 'the filter refuses a group it offered itself');
    }

    public function test_an_offered_group_with_an_accent_is_accepted(): void
    {
        $this->chooseTheOfferedGroup('vezető');
    }

    public function test_an_offered_plain_group_is_accepted(): void
    {
        $this->chooseTheOfferedGroup('moderator+');
    }
}
