<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Notifications\PasswordResetCodeNotification;
use Carbon\CarbonInterface;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Staff change a player's address because the old mailbox is someone else's. The save waits on MySQL
 * for a long time, and the old mailbox's holder asks for a reset code meanwhile.
 */
class EmailChangeDuringADatabaseStallTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @return bool whether the old mailbox's holder could set a new password after the staff change */
    private function oldMailboxTakesTheAccount(int $saveWaitsSeconds): bool
    {
        // As in production: the lock lives in MySQL.
        config(['cache.default' => 'database']);
        Notification::fake();
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $player = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Jatekos', 'email' => 'old@example.com']);
        $this->signInAsManager($manager);

        // The other side of the race, while the UPDATE waits (stands for a held row or a stalled MySQL).
        $asked = false;
        Account::updating(function (Account $account) use ($player, $saveWaitsSeconds, &$asked): void {
            if ($asked || $account->id !== $player->id) {
                return;
            }
            $asked = true;
            // The clock jumps but goes on ticking (travel() would stop it, and the lock's wait loop with it).
            Carbon::setTestNow(fn (CarbonInterface $realNow): CarbonInterface => $realNow->addSeconds($saveWaitsSeconds));
            // Needs no session, so it does not queue behind the manager's.
            $this->postJson('/api/auth/password/forgot', ['email' => 'old@example.com']);
        });

        $this->putJson('/api/management/players/Jatekos/email', ['email' => 'new@example.com'], self::FROM_WEBSITE)->assertOk();
        $this->assertTrue($asked);
        $this->assertSame('new@example.com', $player->fresh()->email);

        $code = null;
        Notification::assertSentOnDemand(PasswordResetCodeNotification::class, function (PasswordResetCodeNotification $mail, array $channels, AnonymousNotifiable $to) use (&$code): bool {
            $code = $mail->code;

            return $to->routes['mail'] === 'old@example.com';
        });

        // Another browser: the holder of the old mailbox.
        $this->asBrowserWithSession(str_repeat('a', 40));
        $this->postJson('/api/auth/password/forgot/verify', ['email' => 'new@example.com', 'code' => $code], self::FROM_WEBSITE);
        $this->asBrowserWithSession($this->lastSessionId());
        $this->postJson('/api/auth/password/reset', ['password' => 'tamado-jelszo1', 'password_confirmation' => 'tamado-jelszo1'], self::FROM_WEBSITE);
        $this->asBrowserWithSession(str_repeat('b', 40));

        return $this->postJson('/api/auth/login', ['username' => 'Jatekos', 'password' => 'tamado-jelszo1'], self::FROM_WEBSITE)->status() === 200;
    }

    public function test_a_code_mailed_to_the_old_address_is_worthless_after_a_slow_save(): void
    {
        $this->assertFalse($this->oldMailboxTakesTheAccount(saveWaitsSeconds: 100), 'a code mailed to the OLD address reset the password after the staff change');
    }

    public function test_the_same_after_a_fast_save(): void
    {
        $this->assertFalse($this->oldMailboxTakesTheAccount(saveWaitsSeconds: 0));
    }
}
