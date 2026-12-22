<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\DisableAccountTwoFactor;
use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Two managers switch the same player's 2FA off at once: the second one's request has already read the
 * player (route binding) when the first one's whole action lands.
 */
class TwoManagersSwitchOffOneTwoFactorTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @return array{int, list<string>} the second manager's answer and whose rows the staff log holds */
    private function secondSwitchOff(bool $firstLandsMeanwhile): array
    {
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $other = Account::factory()->create(['display_name' => 'Masik']);
        $player = Account::factory()->create(['username' => 'jatekos', 'display_name' => 'Jatekos']);
        $this->enableTwoFactor($player);
        $this->signInAsManager($manager);

        $landed = false;
        DB::listen(function ($query) use ($firstLandsMeanwhile, &$landed, $other, $player): void {
            if ($firstLandsMeanwhile && ! $landed && str_contains($query->sql, 'where `username` = ?') && $query->bindings === ['jatekos']) {
                $landed = true;
                app(DisableAccountTwoFactor::class)->handle($other, 'masik@example.com', Account::query()->findOrFail($player->id));
            }
        });

        $status = $this->deleteJson('/api/management/players/Jatekos/two-factor', [], self::FROM_WEBSITE)->getStatusCode();
        $this->assertSame($firstLandsMeanwhile, $landed);
        $this->assertFalse($player->fresh()->twofa_enabled);

        return [$status, ManagementAction::query()->orderBy('id')->pluck('manager_name')->all()];
    }

    public function test_the_second_one_is_refused_and_not_logged(): void
    {
        $this->assertSame([409, ['Masik']], $this->secondSwitchOff(firstLandsMeanwhile: true), 'the staff log says Boss switched off a 2FA that was already off');
    }

    public function test_one_manager_alone_is_logged(): void
    {
        $this->assertSame([200, ['Boss']], $this->secondSwitchOff(firstLandsMeanwhile: false));
    }
}
