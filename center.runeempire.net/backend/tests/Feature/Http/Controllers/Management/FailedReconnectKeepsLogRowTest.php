<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PDO;
use PDOException;
use PDOStatement;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * mysql-global drops the connection right after it stored a staff change, and Laravel's one reconnect meets a
 * server that is full (error 1040: the game servers reconnect at the same time). Only the network edge is faked:
 * the UPDATE really runs and stays. No wrapping transaction on `global`, as in production (inside one Laravel
 * never reconnects).
 */
class FailedReconnectKeepsLogRowTest extends TestCase
{
    use RefreshDatabase, SignsInToManagement;

    protected $connectionsToTransact = ['mysql'];

    protected function tearDown(): void
    {
        DB::purge('global');
        foreach (['accounts', 'center_luckperms_test.luckperms_user_permissions'] as $table) {
            DB::connection('global')->table($table)->delete();
        }
        parent::tearDown();
    }

    /** @return array{int, string|null, int} the answer, the stored address and the number of log rows */
    private function changeEmail(?string $reconnectError): array
    {
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $player = Account::factory()->create(['display_name' => 'Jatekos', 'email' => 'old@example.com']);
        $this->signInAsManager($manager);

        if ($reconnectError !== null) {
            $global = DB::connection('global');
            LosesTheAnswer::$lost = false;
            $global->getPdo()->setAttribute(PDO::ATTR_STATEMENT_CLASS, [LosesTheAnswer::class]);
            $global->setReconnector(fn ($connection) => $connection->setPdo(fn () => throw new PDOException($reconnectError)));
        }

        $status = $this->putJson('/api/management/players/Jatekos/email', ['email' => 'new@example.com'], self::FROM_WEBSITE)->getStatusCode();
        DB::purge('global');

        return [$status, Account::query()->whereKey($player->id)->value('email'), ManagementAction::query()->count()];
    }

    public function test_a_full_server_at_the_reconnect_keeps_the_log_row(): void
    {
        $this->assertSame([500, 'new@example.com', 1], $this->changeEmail('SQLSTATE[HY000] [1040] Too many connections'), 'the address changed and the staff log has no row of it');
    }

    public function test_a_refused_reconnect_keeps_the_log_row(): void
    {
        $this->assertSame([500, 'new@example.com', 1], $this->changeEmail('SQLSTATE[HY000] [2002] Connection refused'));
        ManagementAction::query()->delete();
    }

    public function test_without_an_outage_the_change_is_logged_once(): void
    {
        $this->assertSame([200, 'new@example.com', 1], $this->changeEmail(null));
    }
}

/** Runs the statement for real, then loses the answer of the account's UPDATE. */
class LosesTheAnswer extends PDOStatement
{
    public static bool $lost = false;

    protected function __construct() {}

    public function execute(?array $params = null): bool
    {
        $done = parent::execute($params);
        if (! self::$lost && str_starts_with($this->queryString, 'update `accounts`')) {
            self::$lost = true;
            throw new PDOException('SQLSTATE[HY000]: General error: 2006 MySQL server has gone away');
        }

        return $done;
    }
}
