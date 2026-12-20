<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Sleep;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Two managers change the same player's address. The second one's request was already running (the
 * player read from the database) and waits for the first one's lock; the first change lands meanwhile.
 */
class TwoManagersChangeOneEmailTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @return array{string, string|null, string|null} the address replaced, and the log row's old and new value */
    private function secondChange(bool $firstLandsMeanwhile): array
    {
        // As in production: the lock lives in MySQL.
        config(['cache.default' => 'database']);
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $player = Account::factory()->create(['display_name' => 'Jatekos', 'email' => 'old@example.com']);
        $this->signInAsManager($manager);

        $replaced = 'old@example.com';
        if ($firstLandsMeanwhile) {
            // The other manager's request: holds the player's address lock, saves, lets it go.
            $lock = Cache::lock('password-reset-address:'.$player->id, 120);
            $this->assertTrue($lock->get());
            Sleep::fake();
            Sleep::whenFakingSleep(function () use ($player, $lock, &$replaced): void {
                Account::query()->whereKey($player->id)->update(['email' => 'first@example.com']);
                $replaced = 'first@example.com';
                $lock->release();
            });
        }

        $this->putJson('/api/management/players/Jatekos/email', ['email' => 'second@example.com'], self::FROM_WEBSITE)->assertOk();
        $this->assertSame('second@example.com', $player->fresh()->email);
        $row = ManagementAction::query()->where('target_account_id', $player->id)->sole();

        return [$replaced, $row->old_value, $row->new_value];
    }

    public function test_the_log_names_the_address_that_was_replaced(): void
    {
        [$replaced, $old, $new] = $this->secondChange(firstLandsMeanwhile: true);

        $this->assertSame('first@example.com', $replaced);
        $this->assertSame([$replaced, 'second@example.com'], [$old, $new], 'the staff log names another old address than the one that was replaced');
    }

    public function test_one_manager_is_logged_with_the_old_address(): void
    {
        $this->assertSame(['old@example.com', 'old@example.com', 'second@example.com'], $this->secondChange(firstLandsMeanwhile: false));
    }
}
