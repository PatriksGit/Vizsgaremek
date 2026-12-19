<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use PDOException;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * mysql-global stops right after it stored a staff change: the answer is lost
 * and so is Laravel's one reconnect. The listener stands for the network edge;
 * the UPDATE before it really ran, so its staff log row must stay.
 */
class LostConnectionKeepsLogRowTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @return array{bool, int} whether the 2FA is off, and the number of log rows */
    private function switchOff(bool $answerLost): array
    {
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $player = Account::factory()->create(['display_name' => 'Jatekos']);
        $this->enableTwoFactor($player);
        $this->signInAsManager($manager);

        DB::listen(function ($query) use ($answerLost): void {
            if ($answerLost && str_starts_with($query->sql, 'update `accounts` set `twofa_enabled`')) {
                throw new QueryException('global', $query->sql, [], new PDOException('SQLSTATE[HY000]: General error: 2006 MySQL server has gone away'));
            }
        });
        $this->deleteJson('/api/management/players/Jatekos/two-factor', [], self::FROM_WEBSITE)->assertStatus($answerLost ? 500 : 200);

        return [! $player->fresh()->twofa_enabled, ManagementAction::query()->where('target_account_id', $player->id)->count()];
    }

    public function test_a_change_whose_answer_was_lost_keeps_its_log_row(): void
    {
        $this->assertSame([true, 1], $this->switchOff(answerLost: true), 'the 2FA is off and the staff log has no row of it');
    }

    public function test_a_change_that_worked_has_one_log_row(): void
    {
        $this->assertSame([true, 1], $this->switchOff(answerLost: false));
    }
}
