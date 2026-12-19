<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * LuckPerms tells group names apart by their accents and compares nodes without their case; MySQL's
 * collation folds both. The website has to judge them as the game does.
 */
class ManagementNodeSpellingTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private const array LIVE = ['value' => 1, 'server' => 'global', 'world' => 'global', 'expiry' => 0, 'contexts' => '{}'];

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->account = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    private function playerNode(string $permission, int $value = 1): void
    {
        PluginDatabase::table('luckperms', 'luckperms_user_permissions')->insert(['uuid' => $this->account->uuid, 'permission' => $permission, 'value' => $value] + self::LIVE);
    }

    private function vezetoGroupWith(string $permission): void
    {
        PluginDatabase::table('luckperms', 'luckperms_groups')->insert(['name' => 'vezeto']);
        PluginDatabase::table('luckperms', 'luckperms_group_permissions')->insert(['name' => 'vezeto', 'permission' => $permission] + self::LIVE);
    }

    /** @return array<string, array{string}> */
    public static function denials(): array
    {
        return ['lower case' => ['runecenter.management'], 'mixed case' => ['RuneCenter.Management']];
    }

    #[DataProvider('denials')]
    public function test_a_denied_node_shuts_the_manager_out_in_any_case(string $node): void
    {
        $this->signInAsManager($this->account);
        $this->getJson('/api/management/players', self::FROM_WEBSITE)->assertOk();

        $this->playerNode($node, 0);

        $this->getJson('/api/management/players', self::FROM_WEBSITE)->assertForbidden();
    }

    /** `/lp group vezeto permission set group.vezető`: the walk once asked MySQL for the same group for ever. */
    public function test_a_parent_that_differs_only_in_an_accent_ends_the_walk(): void
    {
        $this->logInOnWebsite($this->account);
        $this->playerNode('group.vezeto');
        $this->vezetoGroupWith('group.vezető');
        $queries = 0;
        DB::listen(function ($query) use (&$queries): void {
            if (str_contains($query->sql, 'luckperms') && ++$queries >= 100) {
                throw new RuntimeException('the LuckPerms walk does not end');
            }
        });

        $this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();

        $this->assertLessThan(20, $queries);
    }

    public function test_a_node_of_a_deleted_accented_group_gives_nothing_from_its_namesake(): void
    {
        $this->playerNode('group.vezető');
        $this->vezetoGroupWith('runecenter.management');
        $this->logInOnWebsite($this->account);
        $this->giveManagementGrant($this->account);

        $this->getJson('/api/management/players', self::FROM_WEBSITE)->assertForbidden()->assertJsonPath('code', 'management.forbidden');
    }
}
